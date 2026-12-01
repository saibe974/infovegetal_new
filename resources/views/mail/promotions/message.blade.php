<!doctype html>
<html lang="fr">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;background:#f3f5f3;font-family:Arial,sans-serif;color:#183328">
    @if($mailing->preheader)<div style="display:none;max-height:0;overflow:hidden">{{ $mailing->preheader }}</div>@endif
    <table role="presentation" width="100%" cellpadding="24"><tr><td align="center">
        <table role="presentation" width="100%" style="max-width:600px;background:white" cellpadding="24">
            @if($banner)<tr><td style="padding:0"><img src="{{ $message->embedData($banner['data'], $banner['name'], $banner['mime']) }}" alt="{{ $mailing->heading ?: $mailing->subject }}" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0"></td></tr>@endif
            <tr><td>
            <p>{{ config('app.name') }}</p>
            <h1>{{ $mailing->heading ?: $mailing->subject }}</h1>
            <div style="line-height:1.6">{!! nl2br(e($mailing->body)) !!}</div>
            @if($products && $productsLayout === 'grid')
            {{-- Grille : 2 cartes par ligne (tables, pas de CSS grid : non supporté par la plupart des clients mail). --}}
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px">
                @foreach(array_chunk($products, 2) as $row)
                <tr>
                    @foreach($row as $product)
                    <td width="50%" valign="top" style="padding:8px">
                        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e3e8e4;border-radius:6px">
                            @if($product['image'])<tr><td align="center" style="padding:12px 12px 0">@if($product['url'])<a href="{{ $product['url'] }}">@endif<img src="{{ $message->embedData($product['image']['data'], $product['image']['name'], $product['image']['mime']) }}" alt="{{ $product['title'] }}" width="240" style="display:block;width:100%;max-width:240px;height:auto;border:0">@if($product['url'])</a>@endif</td></tr>@endif
                            <tr><td style="padding:12px">
                                <p style="margin:0 0 6px;font-weight:bold">@if($product['url'])<a href="{{ $product['url'] }}" style="color:#183328;text-decoration:none">{{ $product['title'] }}</a>@else{{ $product['title'] }}@endif</p>
                                @if($product['description'])<p style="margin:0;font-size:14px;line-height:1.5;color:#44594e">{!! nl2br(e($product['description'])) !!}</p>@endif
                            </td></tr>
                        </table>
                    </td>
                    @endforeach
                    @if(count($row) === 1)<td width="50%" style="padding:8px"></td>@endif
                </tr>
                @endforeach
            </table>
            @elseif($products && $productsLayout === 'flex')
            {{-- Liste : image à gauche, titre et texte à droite. --}}
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px">
                @foreach($products as $product)
                <tr><td style="padding:8px 0;border-bottom:1px solid #e3e8e4">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
                        @if($product['image'])<td width="120" valign="top" style="padding-right:16px">@if($product['url'])<a href="{{ $product['url'] }}">@endif<img src="{{ $message->embedData($product['image']['data'], $product['image']['name'], $product['image']['mime']) }}" alt="{{ $product['title'] }}" width="120" style="display:block;width:120px;height:auto;border:0">@if($product['url'])</a>@endif</td>@endif
                        <td valign="top">
                            <p style="margin:0 0 6px;font-weight:bold">@if($product['url'])<a href="{{ $product['url'] }}" style="color:#183328;text-decoration:none">{{ $product['title'] }}</a>@else{{ $product['title'] }}@endif</p>
                            @if($product['description'])<p style="margin:0;font-size:14px;line-height:1.5;color:#44594e">{!! nl2br(e($product['description'])) !!}</p>@endif
                        </td>
                    </tr></table>
                </td></tr>
                @endforeach
            </table>
            @endif
            @if($mailing->cta_url)<p style="margin-top:28px"><a href="{{ $mailing->cta_url }}" style="display:inline-block;background:#245b40;color:white;padding:12px 20px;text-decoration:none;border-radius:6px">{{ $mailing->cta_label }}</a></p>@endif
            <hr style="margin-top:32px;border:0;border-top:1px solid #ddd">
            <p style="font-size:12px;color:#666">Vous recevez ce message car vous avez accepté les mailings.<br><a href="{{ $unsubscribeUrl }}">Se désinscrire des mailings</a></p>
        </td></tr></table>
    </td></tr></table>
</body>
</html>
