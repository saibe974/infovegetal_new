<?php

namespace App\Http\Controllers;

use App\Domain\Promotions\Enums\PromotionMailingStatus;
use App\Http\Requests\Promotions\SavePromotionMailingRequest;
use App\Mail\PromotionMailMessage;
use App\Models\Product;
use App\Models\Promotion;
use App\Models\PromotionMailing;
use App\Services\PromotionMailImageResolver;
use App\Services\PromotionMailingService;
use App\Services\PromotionPageService;
use App\Services\PromotionWorkspaceDataService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\URL;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

class PromotionMailingController extends Controller
{
    public function __construct(
        private readonly PromotionMailingService $mailings,
        private readonly PromotionWorkspaceDataService $workspace,
        private readonly PromotionPageService $pages,
    ) {}

    public function edit(Promotion $promotion, PromotionMailImageResolver $images): Response
    {
        $this->authorize('update', $promotion);
        $promotion->load(['creator:id,name', 'responsible:id,name']);

        return Inertia::render('promotions/mailing', [
            'promotion' => $this->workspace->for($promotion),
            'mailings' => $promotion->mailings()->withCount([
                'recipients as pending_count' => fn ($query) => $query->where('status', 'pending'),
                'recipients as processing_count' => fn ($query) => $query->where('status', 'processing'),
                'recipients as sent_count' => fn ($query) => $query->where('status', 'sent'),
                'recipients as skipped_count' => fn ($query) => $query->where('status', 'skipped'),
                'recipients as failed_count' => fn ($query) => $query->where('status', 'failed'),
            ])->get(),
            'mailTransport' => config('mail.default'),
            'featuredProducts' => $this->pages->featuredProducts($promotion)->map(fn (Product $product) => [
                'id' => $product->id,
                'title' => $product->pivot->custom_title ?: $product->name,
                'description' => $product->pivot->custom_description,
                // Same bytes the email embeds, as a data URI: the preview shows exactly what will be sent.
                'image' => $images->dataUri($product),
            ])->all(),
        ]);
    }

    public function store(SavePromotionMailingRequest $request, Promotion $promotion): RedirectResponse
    {
        $promotion->mailings()->create([...$request->validated(), 'created_by_id' => $request->user()->authorizationActor()->id]);

        return back()->with('success', 'Brouillon de mailing créé.');
    }

    /** Sends the content being edited (saved or not) to the signed-in user only, without touching any draft or recipient. */
    public function test(SavePromotionMailingRequest $request, Promotion $promotion): JsonResponse
    {
        $user = $request->user();
        if (! filled($user->email)) {
            return response()->json(['message' => 'Votre compte n’a pas d’adresse email.'], 422);
        }
        $mailing = new PromotionMailing($request->validated());
        $mailing->subject = '[Aperçu] '.$mailing->subject;
        $mailing->setRelation('promotion', $promotion);

        try {
            Mail::to($user->email)->send(new PromotionMailMessage($mailing, URL::signedRoute('promotions.unsubscribe', ['user' => $user->id])));
        } catch (Throwable $exception) {
            report($exception);

            return response()->json(['message' => 'L’envoi de l’aperçu a échoué. Vérifiez la configuration du transport email.'], 502);
        }

        return response()->json(['message' => "Aperçu envoyé à {$user->email}."]);
    }

    public function update(SavePromotionMailingRequest $request, Promotion $promotion, PromotionMailing $mailing): RedirectResponse
    {
        $this->assertMailing($promotion, $mailing);
        DB::transaction(function () use ($request, $mailing): void {
            $locked = PromotionMailing::query()->lockForUpdate()->findOrFail($mailing->id);
            $this->mailings->assertDraft($locked);
            $locked->update($request->validated());
        });

        return back()->with('success', 'Brouillon enregistré.');
    }

    public function destroy(Promotion $promotion, PromotionMailing $mailing): RedirectResponse
    {
        $this->assertMailing($promotion, $mailing);
        DB::transaction(function () use ($mailing): void {
            $locked = PromotionMailing::query()->lockForUpdate()->findOrFail($mailing->id);
            $this->mailings->assertDraft($locked);
            $locked->delete();
        });

        return back()->with('success', 'Brouillon supprimé.');
    }

    public function prepare(Request $request, Promotion $promotion, PromotionMailing $mailing): RedirectResponse
    {
        $this->assertMailing($promotion, $mailing);
        $data = $request->validate(['scheduled_at' => ['nullable', 'date', 'after_or_equal:now']]);
        $this->mailings->prepare($mailing, $request->user(), $data['scheduled_at'] ?? null);

        return back()->with('success', 'Destinataires figés. Le mailing attend un lancement manuel.');
    }

    public function sendBatch(Request $request, Promotion $promotion, PromotionMailing $mailing): JsonResponse
    {
        $this->assertMailing($promotion, $mailing);

        return response()->json($this->mailings->sendNext($mailing, $request->user()));
    }

    public function cancel(Promotion $promotion, PromotionMailing $mailing): RedirectResponse
    {
        $this->assertMailing($promotion, $mailing);
        DB::transaction(function () use ($mailing): void {
            $locked = PromotionMailing::query()->lockForUpdate()->findOrFail($mailing->id);
            abort_unless(in_array($locked->status, [PromotionMailingStatus::Ready, PromotionMailingStatus::Sending], true), 409);
            $locked->update(['status' => PromotionMailingStatus::Cancelled, 'completed_at' => now()]);
            $locked->recipients()->where('status', 'pending')->update(['status' => 'skipped', 'skip_reason' => 'Mailing annulé']);
        });
        $this->mailings->progress($mailing);

        return back()->with('success', 'Mailing annulé. Un message déjà en cours peut encore être envoyé.');
    }

    private function assertMailing(Promotion $promotion, PromotionMailing $mailing): void
    {
        $this->authorize('update', $promotion);
        abort_unless($mailing->promotion_id === $promotion->id, 404);
    }
}
