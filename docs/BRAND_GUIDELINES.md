# Silentra for Barbers — Brand Guidelines

> **Status:** Approved brand direction  
> **Brand:** Silentra for Barbers  
> **Parent brand:** Silentra  
> **Tagline:** Built for the craft.  
> **Primary website:** https://barbers.silentra.me/

This document is the canonical visual and verbal identity reference for AI agents, designers, developers, and other contributors working on Silentra for Barbers. Read it before creating or changing any user-facing interface, visual asset, marketing material, or product experience.

## 1. Brand relationship

Silentra for Barbers is a product brand within the Silentra family. It must feel recognisably connected to Silentra through its colour palette, typography, design philosophy, quality bar, and interaction principles.

The product may have its own product-specific layouts and visual compositions, but it is **not a separate unrelated brand**.

- **Silentra:** technology, creativity, engineering, and building digital solutions.
- **Silentra for Barbers:** product, barber-shop operations, organisation, precision, and professional craft.

The relationship is: **same brand system, product-specific expression**.

## 2. Logo — preserve the original

**The existing official Silentra for Barbers logo is approved and must be retained. Do not redesign it.**

Mandatory rules:

- Use the existing logo assets already present in the repository. The current public logo asset includes `public/logo.png`; inspect existing usage and asset references before choosing a variant.
- Do not generate, redraw, trace, reinterpret, simplify, replace, recolour, crop, distort, or add effects to the logo.
- Do not create a new symbol, monogram, wordmark, or alternative logo concept.
- Do not use AI-generated approximations of the logo.
- Preserve the original proportions, spacing, letterforms, and colours.
- Use the appropriate existing asset for the background and context. If a suitable variant does not exist, ask before creating one.
- Never embed a logo into a generated image when the real asset can be placed separately.
- Do not invent a logo file path. Check the repository before referencing assets.

The logo is an identity asset, not a component to be creatively redesigned during ordinary product work.

## 3. Official colour palette

Use the same approved palette as the main Silentra brand. Do not create a separate Barbers palette.

| Token | HEX | Intended use |
|---|---|---|
| Primary background | `#09090B` | Main dark canvas and deep backgrounds |
| Secondary surface | `#171719` | Cards, panels, navigation surfaces |
| Elevated surface | `#202023` | Dialogs, raised cards, floating surfaces |
| Primary text | `#FFFFFF` | Main headings and high-priority text |
| Soft primary text | `#F5F5F5` | Body text on dark surfaces where softer white is appropriate |
| Secondary text | `#A1A1AA` | Supporting text, metadata, descriptions |
| Primary brand accent | `#10B981` | Primary actions, selected states, meaningful emphasis |
| Light brand accent | `#34D399` | Accent highlights, subtle emphasis, positive brand moments |

### Colour usage rules

- Dark charcoal, neutral surfaces, and white/grey typography form the foundation.
- Emerald is an accent, not a background colour for large areas.
- Use green intentionally for primary actions, focus indicators, selected states, and meaningful positive emphasis.
- Do not make every icon, border, heading, or decorative element green.
- Do not introduce blue, purple, gold, orange, red, or other colours as additional brand colours.
- Semantic status colours may be used only where required to communicate status (success, warning, error, information). They are functional UI colours, not additions to the brand palette.
- Do not use gradients as a substitute for the palette. If a gradient is genuinely useful, it must use only approved brand colours and remain subtle.
- Always verify text/background contrast. Never reduce readability to achieve a visual effect.

## 4. Typography

- **Primary typeface:** Geist.
- Use the repository's existing Geist setup and font-loading strategy where available.
- Use a clear typographic hierarchy: display, page title, section heading, body, label, caption, and metadata.
- Prefer concise headings, balanced line lengths, and comfortable line-height.
- Use weight and size to establish hierarchy; do not rely on colour alone.
- Avoid decorative, condensed, novelty, or faux-barbershop typefaces.
- Do not introduce another font without a clear product requirement and explicit approval.

## 5. Brand personality and voice

The brand should feel:

- Premium, but approachable.
- Modern, precise, and dependable.
- Calm and confident, never loud.
- Practical and product-led.
- Respectful of the craft and time of barbers.
- Clear rather than clever.

### Writing rules

- User-facing Portuguese must be **European Portuguese (PT-PT)**, never Brazilian Portuguese.
- Use natural, direct language and familiar terms used in Portugal.
- Keep interface copy short, specific, and action-oriented.
- Explain benefits honestly; do not exaggerate.
- Do not invent features, integrations, prices, limits, customer numbers, testimonials, awards, or guarantees.
- Avoid generic AI/SaaS phrases, empty superlatives, buzzwords, and over-marketing.
- Keep the approved tagline exactly as: **BUILT FOR THE CRAFT.**
- The product should be described as a platform for managing barbershops and bookings, not as a traditional barbershop, barber supply brand, or cosmetics brand.

## 6. Visual direction

The primary external brand and design reference for Silentra is **Apple**. Apple is the benchmark we use for the level of simplicity, premium perception, clarity, consistency, product presentation, attention to detail, and quality of experience expected across Silentra and Silentra for Barbers.

This is an explicit strategic reference, not a vague aesthetic suggestion: when making brand, website, marketing, or product-design decisions, study the principles behind Apple's communication and product experience and aim for a comparable level of refinement. Translate those principles into Silentra's own identity, audience, product, and visual language.

**Apple is the reference; Silentra must remain unmistakably Silentra.** Never copy Apple's logo, wordmark, proprietary assets, campaign concepts, exact layouts, copy, or distinctive compositions. Do not make the product look like an Apple product or imply any affiliation, endorsement, or partnership.

The visual philosophy is therefore **Apple-referenced in quality and execution, original in identity and expression**.

Use:

- Premium minimalism.
- Strong visual hierarchy.
- Generous, intentional negative space.
- Precise alignment and consistent spacing.
- Restrained contrast and subtle borders.
- Realistic, editorial, cinematic photography when photography is appropriate.
- Product screenshots captured from the real application.
- Subtle depth and restrained surface treatments.
- Consistent composition across marketing and product UI.

Avoid:

- Generic SaaS templates and AI-generated design clichés.
- Fake dashboards, invented product screens, or fictional data.
- Decorative gradients, neon glows, excessive blur, and unnecessary glassmorphism.
- Random floating shapes, meaningless charts, and decorative icon clusters.
- Stock imagery that looks staged, artificial, or unrelated to barbershops.
- Overcrowded layouts, excessive cards, and unnecessary visual noise.
- Recreating another brand's logo, campaign, or distinctive design.

### Photography

When imagery is needed, prefer authentic barbershop environments, real tools and materials, barbers at work, client interactions, and carefully composed details. Keep lighting natural or cinematic and colour grading restrained. Do not use generated imagery to represent actual application screens or real customers.

## 7. Product UI principles

The brand must support a clear, efficient management product. Usability always takes priority over decoration.

- Make the next action obvious.
- Keep navigation predictable and consistent.
- Prioritise information hierarchy and scanning.
- Use consistent spacing, component dimensions, radii, and alignment.
- Keep surfaces quiet; reserve emphasis for actions and important information.
- Use the emerald accent sparingly and consistently.
- Provide clear hover, focus, active, disabled, loading, success, and error states.
- Preserve existing product behaviour and information architecture unless the task explicitly asks to change them.
- Do not invent product capabilities or expose non-existent controls.
- Design mobile and desktop intentionally; do not treat mobile as a compressed desktop layout.
- Prevent horizontal overflow and preserve readable content widths.
- Maintain keyboard accessibility and visible focus.

### Component and interaction styling

- Prefer subtle neutral borders over heavy outlines.
- Use restrained shadows only when they clarify elevation.
- Use consistent corner radii; avoid mixing unrelated shape languages.
- Buttons must have clear hierarchy: primary, secondary, and tertiary/destructive where appropriate.
- Inputs must have visible labels, clear focus states, and useful validation messages.
- Empty, loading, and error states should be helpful and calm, not decorative.
- Avoid adding animation to every component.

## 8. Motion and interaction

Motion should make the interface feel responsive and polished, not distract from work.

- Prefer short, purposeful transitions.
- Use smooth ease-in/ease-out curves and consistent timing.
- Use motion for state changes, entrances, exits, and meaningful feedback.
- Avoid bounce-heavy, elastic, exaggerated, or continuously looping effects.
- Avoid parallax or scroll effects that reduce clarity or performance.
- Respect `prefers-reduced-motion` everywhere.
- Never make essential information available only through animation.

## 9. Accessibility and quality

Every brand implementation must preserve:

- WCAG-conscious colour contrast.
- Keyboard navigation and visible focus.
- Semantic HTML and accessible names.
- Clear labels and error descriptions.
- Touch targets suitable for mobile use.
- Readable typography and sensible line lengths.
- Reduced-motion support.
- Responsive behaviour at common viewport sizes.

Do not trade accessibility, performance, or clarity for visual polish.

## 10. Consistency and implementation rules for AI agents

Before making a change:

1. Read the root `AGENTS.md` and this document.
2. Inspect the existing implementation and reuse its design tokens, components, and established patterns.
3. Check the existing logo and assets instead of recreating them.
4. Confirm that any proposed feature or screen exists in the actual product before presenting it.
5. Keep changes scoped to the user's request.

When implementation code and this guide appear to disagree:

- Treat this document as the approved brand direction.
- Treat the current code as evidence of what is implemented today, not automatic permission to invent a different brand.
- Do not silently change global tokens, logo assets, or unrelated components during a task that does not request a brand implementation.
- Call out material discrepancies and propose a separately scoped implementation change.

Do not:

- Replace the existing logo.
- introduce a new colour palette.
- create a separate visual identity for Barbers.
- redesign unrelated pages while implementing a local task.
- claim that visual QA, accessibility checks, tests, or deployment passed unless they were actually run and verified.

## 11. Quick reference

| Decision | Rule |
|---|---|
| Logo | Keep the existing official logo unchanged |
| Brand relationship | Part of the Silentra family |
| Colours | Use the exact Silentra palette in section 3 |
| Typeface | Geist |
| Tagline | BUILT FOR THE CRAFT. |
| Language | PT-PT for Portuguese user-facing copy |
| Visual style | Premium, minimal, precise, editorial |
| Photography | Realistic and relevant; never fake product UI |
| Motion | Subtle, purposeful, reduced-motion aware |
| Priority | Usability, accessibility, performance, consistency |

**Core principle:** Silentra for Barbers should feel like a carefully crafted Silentra product: same colours and philosophy, original logo preserved, and a product experience designed around the daily work of barbers.
