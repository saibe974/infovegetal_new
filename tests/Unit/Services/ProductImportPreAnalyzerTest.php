<?php

use App\Services\ImportSourceReader;
use App\Services\ProductImportPreAnalyzer;

/**
 * @param  array<string, list<string>>  $columns  en-tête => valeurs d'exemple
 * @return array<string, ?string> en-tête => champ proposé
 */
function suggestFor(array $columns): array
{
    $analyzer = new ProductImportPreAnalyzer(new ImportSourceReader);
    $labels = array_keys($columns);
    $result = $analyzer->suggest(array_map(
        fn (string $label) => ['label' => $label, 'samples' => $columns[$label]],
        $labels,
    ));

    return array_combine($labels, array_column($result, 'suggested_target'));
}

test('a file already using the product field names maps one to one', function () {
    expect(suggestFor([
        'ref' => ['193', '137487'],
        'ean13' => ['3604590001934', '3604591374877'],
        'img_link' => ['http://example.test/a.jpg', 'https://example.test/b.jpg'],
        'name' => ['KALANCHOE calendiva D9', 'PICEA glauca D19'],
        'description' => ['KALANCHOE calendiva D9 le pot', 'PICEA glauca D19 le pot P19'],
        'pot' => ['9', '19'],
        'height' => ['', '40'],
        'cond' => ['15', '3'],
        'floor' => ['4', '9'],
        'roll' => ['', '5'],
        'price' => ['1.70', '23.95'],
    ]))->toBe([
        'ref' => 'ref',
        'ean13' => 'ean13',
        'img_link' => 'img_link',
        'name' => 'name',
        'description' => 'description',
        'pot' => 'pot',
        'height' => 'height',
        'cond' => 'cond',
        'floor' => 'floor',
        'roll' => 'roll',
        'price' => 'price',
    ]);
});

test('misaligned headers are corrected by the sample values', function () {
    // Fichier type « Ruiz » : la colonne « Item » contient les photos et
    // « LIENS PHOTOS » un libellé ; aucun champ n'est proposé deux fois.
    expect(suggestFor([
        'Item' => ['https://cq.test/imgDisp/P000436.jpg', 'https://cq.test/imgDisp/P001004.jpg'],
        'DESIGNATION COMMERCIALE' => ['AEONIUM P.20', 'AESCHYNANTUS P.20 COUPE'],
        'LIENS PHOTOS' => ['AEONIUM P.20', 'AESCHYNANTUS P.20 COUPE'],
        '' => [],
        'FAMILLE ARTICLES' => ['Cactèes', 'Fleur'],
        'POT' => ['20 cm', '20 cm'],
        'GENCOD' => ['8435625913107', '8435221510441'],
        'MINIMUM COMMANDE' => ['15', '21'],
        'QTE / ETAGE' => ['15', '21'],
        'TOTAL ROLL' => ['105', '84'],
        'NBR ETAGE' => ['7', '4'],
        'TAUX REMPLISSAGE ROLL / 1 ETAGE' => ['14,29', '25'],
        'PRIX ACHAT' => ['7,2', '5,2'],
        'PRIX DE VENTE' => ['8,57', '6,19'],
    ]))->toBe([
        'Item' => 'img_link',
        'DESIGNATION COMMERCIALE' => 'name',
        'LIENS PHOTOS' => null,
        '' => null,
        'FAMILLE ARTICLES' => 'category_products_id',
        'POT' => 'pot',
        'GENCOD' => 'ean13',
        'MINIMUM COMMANDE' => 'unite',
        'QTE / ETAGE' => 'floor',
        'TOTAL ROLL' => null,
        'NBR ETAGE' => 'roll',
        'TAUX REMPLISSAGE ROLL / 1 ETAGE' => null,
        'PRIX ACHAT' => 'price',
        'PRIX DE VENTE' => null,
    ]);
});

test('plate, floor and roll quantities and prices go to their own fields', function () {
    // En-têtes type « DDK ».
    expect(suggestFor([
        'Code' => ['A3199', 'B0007'],
        'Codebarre' => ['8435625913107', '8435221510441'],
        'Description' => ['Aeonium arboreum', 'Aeschynanthus coupe'],
        'Hauteur' => ['25', '30-40'],
        'Diamètre de pot' => ['12', '14'],
        'Qté plaque' => ['10', '8'],
        'Qté étage' => ['6', '5'],
        'Qté CC' => ['5', '4'],
        'Prix plaque' => ['2,10', '3,50'],
        'Prix étage' => ['1,95', '3,20'],
        'Prix CC' => ['1,80', '3,00'],
        'Images' => ['https://img.test/1.jpg', 'https://img.test/2.jpg'],
        'Producteur' => ['Kwekerij Jansen', 'Plantas Sur'],
        'Cde producteur' => ['KJ', 'PS'],
        'Mini de conditionnement' => ['1', '2'],
    ]))->toBe([
        'Code' => 'ref',
        'Codebarre' => 'ean13',
        'Description' => 'description',
        'Hauteur' => 'height',
        'Diamètre de pot' => 'pot',
        'Qté plaque' => 'cond',
        'Qté étage' => 'floor',
        'Qté CC' => 'roll',
        'Prix plaque' => 'price',
        'Prix étage' => 'price_floor',
        'Prix CC' => 'price_roll',
        'Images' => 'img_link',
        'Producteur' => null,
        'Cde producteur' => null,
        'Mini de conditionnement' => 'unite',
    ]);
});

test('ambiguous words only match when they are the whole header', function () {
    // En-têtes type « Eurofleurs ».
    expect(suggestFor([
        'id' => ['1', '2'],
        'ean' => ['4000627096451', '4000627096468'],
        'article' => ['Calluna vulgaris', 'Erica gracilis'],
        'groupe' => ['Plantes de saison', 'Plantes de saison'],
        'pot' => ['10.5', '12'],
        'hauteur' => ['15', '20'],
        'pcs/pal' => ['10', '8'],
        'pal par étage' => ['4', '4'],
        'pal par cc' => ['5', '5'],
        'prix plaque' => ['0.95', '1.20'],
        'prix étage' => ['0.90', '1.10'],
        'prix cc' => ['0.85', '1.00'],
        'prix promo' => ['', '0.80'],
        'code tva' => ['1', '1'],
        'remarque' => ['Bicolore', 'Rose'],
        'image' => ['https://ef.test/1.jpg', 'https://ef.test/2.jpg'],
    ]))->toBe([
        'id' => null,
        'ean' => 'ean13',
        'article' => 'name',
        'groupe' => 'category_products_id',
        'pot' => 'pot',
        'hauteur' => 'height',
        'pcs/pal' => 'cond',
        'pal par étage' => 'floor',
        'pal par cc' => 'roll',
        'prix plaque' => 'price',
        'prix étage' => 'price_floor',
        'prix cc' => 'price_roll',
        'prix promo' => null,
        'code tva' => 'tva_id',
        'remarque' => 'description',
        'image' => 'img_link',
    ]);
});

test('the peplant sample file is mapped from its headers and values', function () {
    $analysis = (new ProductImportPreAnalyzer(new ImportSourceReader))
        ->analyze(__DIR__.'/../../Fixtures/peplant_minimum.csv');

    expect($analysis['detected_header_row_index'])->toBe(0)
        ->and(array_column($analysis['columns'], 'suggested_target', 'normalized_key'))->toBe([
            'ref' => 'ref',
            'barcode' => 'ean13',
            'leverancier' => null,
            'min' => null,
            'omschrijving-foto' => 'name',
            'photo-link' => 'img_link',
            'famille' => 'category_products_id',
            'remarques' => 'description',
            'pot' => 'pot',
            'hauteur' => 'height',
            'diameter' => null,
            'emballage' => 'cond',
            'prix' => 'price',
            'prix-etage' => 'price_floor',
            'prix-cc' => 'price_roll',
            'promo' => null,
            'unite-carton' => 'unite',
            'tags' => null,
        ]);
});

test('without a recognisable header, only barcodes and image links are guessed', function () {
    expect(suggestFor([
        'Column 1' => ['3604590001934', '3604591374877'],
        'Column 2' => ['https://example.test/a.jpg', 'https://example.test/b.jpg'],
        'Column 3' => ['12.50', '8.90'],
        'Column 4' => ['Rose', 'Tulipe'],
    ]))->toBe([
        'Column 1' => 'ean13',
        'Column 2' => 'img_link',
        'Column 3' => null,
        'Column 4' => null,
    ]);
});
