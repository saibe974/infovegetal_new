{{ $mailing->heading ?: $mailing->subject }}

{{ $mailing->body }}

@foreach($products as $product)
- {{ $product['title'] }}@if($product['url']) : {{ $product['url'] }}@endif

@if($product['description'])
  {{ $product['description'] }}
@endif
@endforeach

@if($mailing->cta_url)
{{ $mailing->cta_label }} : {{ $mailing->cta_url }}
@endif

Se désinscrire des mailings : {{ $unsubscribeUrl }}
