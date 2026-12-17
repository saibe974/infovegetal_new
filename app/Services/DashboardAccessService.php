<?php

namespace App\Services;

use App\Http\Controllers\Settings\DashboardLayoutController;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Accès aux widgets du dashboard selon le rôle, et agencements prédéfinis par rôle.
 *
 * Le rôle pris en compte est le plus haut des rôles propres du compte affiché :
 * pendant une impersonation, on voit le dashboard de la personne impersonnée.
 */
class DashboardAccessService
{
    /** Du plus bas au plus haut. */
    public const ROLES = ['guest', 'client', 'supplier', 'commercial', 'admin', 'dev'];

    /** Rôle minimum prévu par le code, tant qu'un dev ne l'a pas changé. */
    public const DEFAULT_MIN_ROLES = [
        'recent-logins' => 'commercial',
        'users' => 'commercial',
        'carriers' => 'admin',
    ];

    private ?array $minRoles = null;

    public static function rank(?string $role): int
    {
        $rank = $role === null ? false : array_search($role, self::ROLES, true);

        return $rank === false ? -1 : $rank;
    }

    /** Plus haut rôle propre (hors impersonateur), null si aucun rôle connu. */
    public function roleOf(User $user): ?string
    {
        $best = null;
        foreach ($user->getRoleNames() as $name) {
            if (self::rank($name) > self::rank($best)) {
                $best = $name;
            }
        }

        return $best;
    }

    /** Réglages réservés aux dev (impersonation non stricte comprise, comme hasRole). */
    public function canManage(User $user): bool
    {
        return $user->hasRole('dev');
    }

    /** @return array<string, string|null> type => rôle minimum (null : tout le monde) */
    public function minRoles(): array
    {
        if ($this->minRoles === null) {
            $this->minRoles = array_merge(
                self::DEFAULT_MIN_ROLES,
                DB::table('dashboard_widget_roles')->pluck('min_role', 'type')->all(),
            );
        }

        return $this->minRoles;
    }

    public function setMinRole(string $type, ?string $role): void
    {
        DB::table('dashboard_widget_roles')->updateOrInsert(
            ['type' => $type],
            ['min_role' => $role, 'updated_at' => now(), 'created_at' => now()],
        );
        $this->minRoles = null;
    }

    public function allows(?string $role, string $type): bool
    {
        $min = $this->minRoles()[$type] ?? null;

        return $min === null || self::rank($role) >= self::rank($min);
    }

    /** Retire les widgets que ce rôle ne peut pas voir. */
    public function filter(array $widgets, ?string $role): array
    {
        return array_values(array_filter(
            $widgets,
            fn ($widget) => is_array($widget) && $this->allows($role, (string) ($widget['type'] ?? '')),
        ));
    }

    /**
     * Agencements enregistrés, du rôle le plus haut au plus bas, puis du plus ancien au plus récent :
     * le premier d'un rôle est son agencement par défaut.
     *
     * @return array<int, array{id: int, role: string, name: string, widgets: array}>
     */
    public function presets(): array
    {
        return DB::table('dashboard_presets')
            ->orderBy('id')
            ->get(['id', 'role', 'name', 'widgets'])
            ->filter(fn ($row) => self::rank($row->role) >= 0)
            ->map(function ($row) {
                $widgets = json_decode((string) $row->widgets, true);

                return [
                    'id' => (int) $row->id,
                    'role' => $row->role,
                    'name' => $row->name,
                    'widgets' => $this->filter(is_array($widgets) ? $widgets : [], $row->role),
                ];
            })
            ->sortByDesc(fn ($preset) => self::rank($preset['role']))
            ->values()
            ->all();
    }

    /** Agencements proposés à ce rôle : le sien et ceux des rôles inférieurs, sans les widgets interdits. */
    public function presetsFor(?string $role): array
    {
        $rank = self::rank($role);

        return array_values(array_map(
            fn ($preset) => [...$preset, 'widgets' => $this->filter($preset['widgets'], $role)],
            array_filter($this->presets(), fn ($preset) => self::rank($preset['role']) <= $rank),
        ));
    }

    /** Premier agencement du rôle, sinon du premier rôle inférieur qui en a un. */
    public function presetFor(?string $role): ?array
    {
        $available = $this->presetsFor($role);

        return $available === [] ? null : $available[0]['widgets'];
    }

    /** Crée ($id null) ou modifie un agencement ; $widgets null : widgets inchangés. */
    public function savePreset(?int $id, string $role, string $name, ?array $widgets): array
    {
        $values = ['role' => $role, 'name' => $name, 'updated_at' => now()];
        if ($widgets !== null) {
            $values['widgets'] = json_encode($this->filter($widgets, $role), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        } elseif ($id !== null) {
            // Rôle abaissé : on retire les widgets désormais au-dessus.
            $current = json_decode((string) DB::table('dashboard_presets')->where('id', $id)->value('widgets'), true);
            $values['widgets'] = json_encode($this->filter(is_array($current) ? $current : [], $role), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        }

        if ($id === null) {
            $id = DB::table('dashboard_presets')->insertGetId([...$values, 'widgets' => $values['widgets'] ?? '[]', 'created_at' => now()]);
        } else {
            DB::table('dashboard_presets')->where('id', $id)->update($values);
        }

        return collect($this->presets())->firstWhere('id', $id);
    }

    public function deletePreset(int $id): void
    {
        DB::table('dashboard_presets')->where('id', $id)->delete();
    }

    /** Layout affiché : celui de l'utilisateur, sinon l'agencement de son rôle ; sans les widgets interdits. */
    public function layoutFor(User $user): ?array
    {
        $role = $this->roleOf($user);
        $stored = DashboardLayoutController::layoutFor($user);

        return $stored !== null ? $this->filter($stored, $role) : $this->presetFor($role);
    }

    /** Props de la page dashboard. */
    public function pageProps(User $user): array
    {
        $role = $this->roleOf($user);
        $canManage = $this->canManage($user);

        return [
            'dashboardLayout' => $this->layoutFor($user),
            'dashboardAccess' => [
                'role' => $role,
                'roles' => self::ROLES,
                'minRoles' => (object) $this->minRoles(),
                'canManage' => $canManage,
                // Les dev gèrent tous les agencements ; les autres choisissent parmi ceux de leur rôle et en dessous.
                'presets' => $canManage ? $this->presets() : $this->presetsFor($role),
                'defaultLayout' => $this->presetFor($role),
            ],
        ];
    }
}
