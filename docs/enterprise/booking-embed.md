# Silentra Booking Embed

The Enterprise booking embed places the Silentra booking flow inside an existing website. The host website keeps its own design and navigation; the booking flow runs in a cross-origin iframe.

## Basic installation

Add a container where the booking flow should appear, then load the official SDK:

```html
<div id="silentra-booking"></div>
<script
  src="https://barbers.silentra.me/silentra-booking.js"
  data-silentra-slug="your-barbershop-slug"
  data-silentra-target="#silentra-booking"
  async
></script>
```

## Pin a location

For a multi-location organization, pass the public location slug:

```html
<script
  src="https://barbers.silentra.me/silentra-booking.js"
  data-silentra-slug="your-barbershop-slug"
  data-silentra-location="downtown"
  async
></script>
```

Omit `data-silentra-location` to let the customer choose among public locations.

## Options

| Attribute | Required | Description |
| --- | --- | --- |
| `data-silentra-slug` | Yes | Public barbershop slug. |
| `data-silentra-location` | No | Public location slug to preselect. |
| `data-silentra-target` | No | CSS selector for the container. Defaults to inserting the iframe after the script. |
| `data-silentra-height` | No | Iframe height in pixels. Defaults to 820; accepted range is 560–1600. |
| `data-silentra-base-url` | No | Override for local development. Production origins must use HTTPS. |

## Authorized origins

Before the embed can load, the Enterprise owner must enable it and register exact HTTPS origins. The authenticated settings endpoint is:

- `GET /api/enterprise/booking-embed`
- `PATCH /api/enterprise/booking-embed`

Example request:

```json
{
  "enabled": true,
  "allowedOrigins": ["https://www.example.com", "https://booking.example.com"]
}
```

The server accepts up to 20 exact origins. Paths, wildcards, credentials and non-HTTPS origins are rejected. The embed page checks the browser-supplied `Referer` origin against this tenant-specific allowlist before rendering. The request proxy also emits a per-tenant `Content-Security-Policy` with `frame-ancestors` restricted to the registered origins (and `self`); missing, unregistered or failed lookups receive `frame-ancestors 'none'`. Embed responses are marked private and non-cacheable. The settings table is private and accessible only through trusted server routes.

## Completion event

The host page can listen for a successful booking:

```js
document.addEventListener('silentra:booking-completed', function (event) {
  // event.detail.slug
  // event.detail.location
});
```

The SDK validates both the iframe's origin and its `contentWindow` before forwarding this event.

## Release requirements

This loader is part of the Enterprise implementation. Before enabling it for production customers, run browser E2E tests for allowed and denied origins, missing Referer, booking, payment/prepayment, mobile sizing, and cross-origin messaging. Do not treat possession of the script URL as an authorization mechanism.
