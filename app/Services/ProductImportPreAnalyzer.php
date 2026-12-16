<?php

namespace App\Services;

class ProductImportPreAnalyzer
{
    /**
     * Reconnaissance des en-têtes fournisseur, par champ produit.
     *
     * L'en-tête est réduit à des mots (slug découpé sur « - », pluriels
     * ramenés au singulier). Une expression « mot1 mot2 » correspond quand
     * tous ses mots sont présents ; préfixée de « = », elle ne vaut que si
     * l'en-tête entier est exactement elle (mots trop ambigus seuls, comme
     * « code » ou « article »). `exclude` écarte le champ dès qu'un de ces
     * mots est présent (« prix etage » n'est pas `price`).
     *
     * Rappel de sens (PriceCalculatorService) : pièces par roll =
     * cond (pièces par plaque) × floor (plaques par étage) × roll (étages par roll).
     */
    private const FIELD_RULES = [
        'ref' => [
            'phrases' => ['ref', 'reference', 'sku', 'referencia', 'artikelnummer', 'artnr', 'code article', 'code produit', 'item code', 'art nr', '=code', '=item', '=codigo', '=article code'],
            'exclude' => ['tva', 'vat', 'btw', 'barre', 'codebarre', 'barcode', 'ean', 'gencod', 'producteur', 'producer', 'photo', 'image', 'img', 'postal'],
        ],
        'ean13' => [
            'phrases' => ['ean', 'ean13', 'gencod', 'gencode', 'barcode', 'codebarre', 'code barre', 'gtin', 'upc'],
            'exclude' => [],
        ],
        'name' => [
            'phrases' => ['name', 'nom', 'designation', 'libelle', 'omschrijving', 'denominacion', 'product name', 'nom produit', '=article', '=latin', '=variete', '=produit', '=product', '=naam'],
            'exclude' => ['producteur', 'producer', 'categorie', 'category', 'famille', 'photo', 'image', 'img', 'fichier', 'file'],
        ],
        'description' => [
            'phrases' => ['description', 'remarque', 'commentaire', 'observation', 'details', 'descripcion', '=desc', '=rem', '=info', '=note'],
            'exclude' => ['photo', 'image', 'img'],
        ],
        'price' => [
            'phrases' => ['prix', 'price', 'tarif', 'precio', 'prijs', 'cost', 'pu', 'prix achat', 'prix plaque', 'prix unitaire', 'prix ht', 'prix net'],
            'exclude' => ['etage', 'floor', 'roll', 'cc', 'chariot', 'cart', 'promo', 'pvc', 'conseille', 'total', 'remise', 'devise', 'tva'],
        ],
        'price_floor' => [
            'phrases' => ['prix etage', 'price floor', 'prix etagere', 'prix plateau etage'],
            'exclude' => ['promo'],
        ],
        'price_roll' => [
            'phrases' => ['prix roll', 'prix cc', 'prix chariot', 'price roll', 'price cart', 'prix cart'],
            'exclude' => ['promo'],
        ],
        'stock' => [
            'phrases' => ['stock', 'disponible', 'disponibilite', 'availability', 'voorraad', 'inventaire', '=dispo', '=qty', '=quantite', '=qte', '=available'],
            'exclude' => ['etage', 'roll', 'cc', 'plaque', 'minimum', 'mini', 'min'],
        ],
        'unite' => [
            'phrases' => ['minimum', 'mini', 'moq', 'unite', 'min order', 'quantite minimale', '=min'],
            'exclude' => ['prix', 'price'],
        ],
        'category_products_id' => [
            'phrases' => ['categorie', 'category', 'famille', 'groupe', 'rayon', 'gamme', 'family', 'familia', 'catalogue', '=fam', '=type', '=group'],
            'exclude' => ['producteur', 'producer'],
        ],
        'img_link' => [
            'phrases' => ['image', 'img', 'photo', 'picture', 'foto', 'visuel', 'imagen'],
            'exclude' => [],
        ],
        'cond' => [
            'phrases' => ['cond', 'conditionnement', 'colisage', 'emballage', 'packing', 'verpakking', 'pcs', 'qte plaque', 'piece plaque', 'qty tray', 'par plaque', 'par carton'],
            'exclude' => ['prix', 'price', 'mini', 'minimum', 'min', 'etage', 'roll', 'cc'],
        ],
        'floor' => [
            'phrases' => ['etage', 'floor', 'layer', 'laag'],
            'exclude' => ['prix', 'price', 'nbr', 'nb', 'nombre', 'number', 'taux', 'remplissage', 'total'],
        ],
        'roll' => [
            'phrases' => ['roll', 'cc', 'chariot', 'cart', 'nbr etage', 'nb etage', 'nombre etage', 'etage roll', 'etage cc'],
            'exclude' => ['prix', 'price', 'taux', 'remplissage', 'total'],
        ],
        'tva_id' => [
            'phrases' => ['tva', 'vat', 'btw', 'iva'],
            'exclude' => [],
        ],
        'height' => [
            'phrases' => ['hauteur', 'height', 'hoogte', 'altura', '=haut', '=h', '=taille', '=h cm'],
            'exclude' => ['pot', 'prix', 'price'],
        ],
        'pot' => [
            'phrases' => ['pot', 'diametre', 'diameter', 'potmaat', 'maceta', 'diam'],
            'exclude' => ['prix', 'price'],
        ],
        'active' => [
            'phrases' => ['active', 'actif', 'enabled', '=statut', '=status'],
            'exclude' => [],
        ],
        'producer_id' => [
            'phrases' => ['producteur', 'producer', 'kweker', 'grower', 'productor'],
            'exclude' => ['code', 'cde', 'nom', 'name'],
        ],
    ];

    /** Score minimal pour proposer un champ. */
    private const MIN_SUGGESTION_SCORE = 5;

    public function __construct(
        private readonly ImportSourceReader $sourceReader,
    ) {}

    public function analyze(string $fullPath, ?int $forcedHeaderRowIndex = null, ?string $forcedDelimiter = null): array
    {
        $preview = $this->sourceReader->preview($fullPath, 25, $forcedDelimiter);
        $rows = $preview['rows'];

        if ($rows === []) {
            throw new \RuntimeException('Le fichier exemple est vide ou illisible.');
        }

        $headerCandidates = $this->rankHeaderRows($rows);
        $detectedHeaderRowIndex = $forcedHeaderRowIndex ?? ($headerCandidates[0]['index'] ?? ($rows[0]['index'] ?? 0));
        $columns = $this->buildColumns($rows, $detectedHeaderRowIndex);

        return [
            'format' => $preview['format'],
            'source_delimiter' => $preview['delimiter'],
            'rows' => $rows,
            'detected_header_row_index' => $detectedHeaderRowIndex,
            'header_candidates' => array_slice($headerCandidates, 0, 5),
            'columns' => $columns,
        ];
    }

    /**
     * Propose un champ par colonne à partir de son en-tête et d'exemples de
     * valeurs ; chaque champ n'est proposé qu'une fois (meilleur score).
     *
     * @param  list<array{label: string, samples: list<string>}>  $columns
     * @return list<array{suggested_target: ?string, candidates: list<array{field: string, score: int}>}>
     */
    public function suggest(array $columns): array
    {
        $scored = [];
        foreach ($columns as $position => $column) {
            $normalizedKey = $this->sourceReader->normalizeKey($column['label']);
            $scores = $this->scoreColumn($normalizedKey, $column['samples']);
            arsort($scores);
            $scored[$position] = $scores;
        }

        $pairs = [];
        foreach ($scored as $position => $scores) {
            foreach ($scores as $field => $score) {
                if ($score >= self::MIN_SUGGESTION_SCORE) {
                    $pairs[] = [$position, $field, $score];
                }
            }
        }

        usort($pairs, fn (array $a, array $b) => [$b[2], $a[0]] <=> [$a[2], $b[0]]);

        $assigned = [];
        $usedFields = [];
        foreach ($pairs as [$position, $field, $score]) {
            if (isset($assigned[$position]) || isset($usedFields[$field])) {
                continue;
            }
            $assigned[$position] = $field;
            $usedFields[$field] = true;
        }

        $result = [];
        foreach ($scored as $position => $scores) {
            $candidates = [];
            foreach (array_slice(array_filter($scores, fn (int $score) => $score > 0), 0, 3, true) as $field => $score) {
                $candidates[] = ['field' => $field, 'score' => $score];
            }

            $result[$position] = [
                'suggested_target' => $assigned[$position] ?? null,
                'candidates' => $candidates,
            ];
        }

        return $result;
    }

    private function rankHeaderRows(array $rows): array
    {
        $ranked = [];
        $candidateRows = array_slice($rows, 0, 20);

        foreach ($candidateRows as $position => $row) {
            $cells = $row['cells'] ?? [];
            $nonEmptyCells = array_values(array_filter($cells, fn (string $value) => trim($value) !== ''));
            if ($nonEmptyCells === []) {
                $ranked[] = ['index' => $row['index'], 'score' => 0];

                continue;
            }

            $score = min(count($nonEmptyCells), 8);

            foreach ($nonEmptyCells as $cell) {
                $best = max(array_values($this->headerScores($this->sourceReader->normalizeKey($cell))) ?: [0]);
                if ($best >= 10) {
                    $score += 6;
                } elseif ($best > 0) {
                    $score += 3;
                }
            }

            $nextRows = array_slice($rows, $position + 1, 5);
            $score += $this->scoreFollowingRows($cells, $nextRows);

            // Une ligne de données ressemble peu à une ligne d'en-tête.
            if ($this->looksLikeFreeText($nonEmptyCells)) {
                $score -= 4;
            }
            if (array_filter($nonEmptyCells, fn (string $value) => $this->isValidEan13($value) || $this->isUrl($value)) !== []) {
                $score -= 6;
            }

            $ranked[] = [
                'index' => $row['index'],
                'score' => $score,
            ];
        }

        usort($ranked, fn (array $left, array $right) => $right['score'] <=> $left['score']);

        return $ranked;
    }

    private function buildColumns(array $rows, int $headerRowIndex): array
    {
        $headerRow = collect($rows)->firstWhere('index', $headerRowIndex);
        $headerCells = $headerRow['cells'] ?? [];
        $maxColumns = max(array_map(fn (array $row) => count($row['cells'] ?? []), $rows));
        $headerPosition = 0;

        foreach ($rows as $position => $row) {
            if (($row['index'] ?? null) === $headerRowIndex) {
                $headerPosition = $position;
                break;
            }
        }

        $sampleRows = array_values(array_filter(
            array_slice($rows, $headerPosition + 1, 8),
            fn (array $row) => array_filter($row['cells'] ?? [], fn (string $value) => $value !== '') !== []
        ));

        $columns = [];
        for ($columnIndex = 0; $columnIndex < $maxColumns; $columnIndex++) {
            $label = trim((string) ($headerCells[$columnIndex] ?? ''));
            if ($label === '') {
                $label = 'Column '.($columnIndex + 1);
            }

            $samples = [];
            foreach ($sampleRows as $row) {
                $value = trim((string) ($row['cells'][$columnIndex] ?? ''));
                if ($value !== '') {
                    $samples[] = $value;
                }
                if (count($samples) >= 5) {
                    break;
                }
            }

            $columns[] = [
                'index' => $columnIndex,
                'source_label' => $label,
                'normalized_key' => $this->sourceReader->normalizeKey($label),
                'samples' => $samples,
            ];
        }

        $suggestions = $this->suggest(array_map(
            fn (array $column) => ['label' => $column['source_label'], 'samples' => $column['samples']],
            $columns,
        ));

        foreach ($columns as $position => $column) {
            $columns[$position]['samples'] = array_slice($column['samples'], 0, 3);
            $columns[$position]['suggested_target'] = $suggestions[$position]['suggested_target'];
            $columns[$position]['candidates'] = array_map(
                fn (array $candidate) => $candidate + ['label' => $column['source_label']],
                $suggestions[$position]['candidates'],
            );
        }

        return $columns;
    }

    private function scoreFollowingRows(array $headerCells, array $nextRows): int
    {
        if ($nextRows === []) {
            return 0;
        }

        $score = 0;
        foreach ($headerCells as $columnIndex => $headerCell) {
            $headerScores = array_filter($this->headerScores($this->sourceReader->normalizeKey((string) $headerCell)));
            if ($headerScores === []) {
                continue;
            }

            $samples = [];
            foreach ($nextRows as $row) {
                $value = trim((string) ($row['cells'][$columnIndex] ?? ''));
                if ($value !== '') {
                    $samples[] = $value;
                }
            }

            if ($samples === []) {
                continue;
            }

            arsort($headerScores);
            $field = array_key_first($headerScores);
            if ($this->contentAdjustment($field, $samples, true) > 0) {
                $score += 3;
            }
        }

        return $score;
    }

    /**
     * @return array<string, int> score par champ
     */
    private function scoreColumn(string $normalizedKey, array $samples): array
    {
        $scores = [];
        foreach ($this->headerScores($normalizedKey) as $field => $headerScore) {
            $hasHeader = $headerScore > 0;
            $score = $headerScore + $this->contentAdjustment($field, $samples, $hasHeader);
            $scores[$field] = max(0, $score);
        }

        return $scores;
    }

    /**
     * @return array<string, int> score d'en-tête par champ (0 si aucun rapport)
     */
    private function headerScores(string $normalizedKey): array
    {
        $tokens = $this->tokens($normalizedKey);
        $scores = [];

        foreach (self::FIELD_RULES as $field => $rule) {
            $scores[$field] = 0;
            if ($tokens === [] || array_intersect($tokens, $rule['exclude']) !== []) {
                continue;
            }

            // Le nom canonique du champ (fichiers déjà au format maison).
            if ($normalizedKey === str_replace('_', '-', $field)) {
                $scores[$field] = 12;

                continue;
            }

            foreach ($rule['phrases'] as $phrase) {
                $exactOnly = str_starts_with($phrase, '=');
                $phraseTokens = $this->tokens(str_replace(' ', '-', ltrim($phrase, '=')));

                if ($phraseTokens === $tokens) {
                    $scores[$field] = max($scores[$field], 10);
                } elseif (! $exactOnly && array_diff($phraseTokens, $tokens) === []) {
                    // Une expression de plusieurs mots est plus précise.
                    $scores[$field] = max($scores[$field], 5 + count($phraseTokens));
                }
            }
        }

        return $scores;
    }

    /**
     * Ajuste le score selon les valeurs d'exemple : confirme ou contredit
     * l'en-tête, et reconnaît seul les EAN et les URL d'image.
     */
    private function contentAdjustment(string $field, array $samples, bool $hasHeader): int
    {
        if ($samples === []) {
            // Colonne vide dans l'exemple : ne doit pas passer devant une
            // colonne remplie au même en-tête (« MIN. » vide, « UNITE/CARTON »).
            return $hasHeader ? -4 : 0;
        }

        $count = count($samples);
        $ratio = fn (callable $test) => count(array_filter($samples, $test)) / $count;

        $ean = $ratio(fn (string $value) => $this->isValidEan13($value));
        $url = $ratio(fn (string $value) => $this->isUrl($value) || $this->isImageFile($value));
        $decimal = $ratio(fn (string $value) => $this->isNumeric($value));
        $integer = $ratio(fn (string $value) => preg_match('/^\d+$/', str_replace(' ', '', $value)) === 1);
        $withDigit = $ratio(fn (string $value) => preg_match('/\d/', $value) === 1);
        $withLetters = $ratio(fn (string $value) => preg_match('/\p{L}/u', $value) === 1);
        $averageLength = array_sum(array_map('mb_strlen', $samples)) / $count;

        if (! $hasHeader) {
            return match (true) {
                $field === 'ean13' && $ean >= 0.5 => 9,
                $field === 'img_link' && $url >= 0.5 => 9,
                default => 0,
            };
        }

        return match ($field) {
            'ean13' => $ean >= 0.5 ? 6 : ($ean > 0 ? 2 : -8),
            'img_link' => $url >= 0.5 ? 5 : -8,
            'price', 'price_floor', 'price_roll' => $decimal >= 0.5 ? 2 : -8,
            // « 3*10*1 » (Peplant) reste plausible : chiffres mais pas un nombre.
            'cond', 'floor', 'roll', 'unite', 'stock' => match (true) {
                $integer >= 0.5 => 2,
                $decimal >= 0.5, $withDigit >= 0.5 => 0,
                default => -6,
            },
            'producer_id' => $integer >= 0.5 ? 1 : -8,
            'pot', 'height' => $withDigit >= 0.5 ? 1 : -6,
            'tva_id' => $decimal >= 0.5 ? 1 : -4,
            'name' => match (true) {
                $withLetters < 0.5 || $url > 0 => -8,
                $averageLength > 120 => -2,
                default => 2,
            },
            'description' => match (true) {
                $withLetters < 0.5 || $url > 0 => -8,
                $averageLength > 40 => 2,
                default => 0,
            },
            'category_products_id' => $url > 0 || $ean > 0 ? -8 : 1,
            'ref' => match (true) {
                $url > 0 => -8,
                $ean >= 0.5 => -3,
                default => 1,
            },
            'active' => $ratio(fn (string $value) => in_array(mb_strtolower($value), ['0', '1', 'oui', 'non', 'yes', 'no', 'true', 'false', 'o', 'n', 'y'], true)) >= 0.5 ? 2 : -6,
            default => 0,
        };
    }

    /**
     * Mots d'un en-tête normalisé, au singulier.
     *
     * @return list<string>
     */
    private function tokens(string $normalizedKey): array
    {
        $tokens = array_values(array_filter(explode('-', $normalizedKey), fn (string $token) => $token !== ''));

        return array_map(
            fn (string $token) => strlen($token) > 3 && str_ends_with($token, 's') ? substr($token, 0, -1) : $token,
            $tokens,
        );
    }

    private function looksLikeFreeText(array $values): bool
    {
        $longValues = array_filter($values, fn (string $value) => mb_strlen($value) > 40);

        return count($longValues) >= max(1, (int) floor(count($values) / 2));
    }

    private function isNumeric(string $value): bool
    {
        $normalized = str_replace([' ', "\u{a0}", '€', ','], ['', '', '', '.'], trim($value));

        return $normalized !== '' && is_numeric($normalized);
    }

    private function isUrl(string $value): bool
    {
        return preg_match('#^(https?:)?//\S+$#i', trim($value)) === 1 || preg_match('#^www\.\S+$#i', trim($value)) === 1;
    }

    private function isImageFile(string $value): bool
    {
        return preg_match('/^\S+\.(jpe?g|png|gif|webp)$/i', trim($value)) === 1;
    }

    private function isValidEan13(string $value): bool
    {
        $digits = preg_replace('/\D+/', '', $value);
        if (strlen($digits) !== 13 || ! preg_match('/^[\d\s.-]+$/', trim($value))) {
            return false;
        }

        $sum = 0;
        for ($index = 0; $index < 12; $index++) {
            $digit = (int) $digits[$index];
            $sum += $index % 2 === 0 ? $digit : $digit * 3;
        }

        $checksum = (10 - ($sum % 10)) % 10;

        return $checksum === (int) $digits[12];
    }
}
