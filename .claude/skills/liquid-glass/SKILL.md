---
name: liquid-glass
description: Build reusable Liquid Glass effects for web interfaces using JavaScript or TypeScript, with optical refraction, subtle RGB separation, pointer-driven optical aberration and a CSS fallback. Use for cards, buttons, panels, overlays, backgrounds, navigation bars, dropdowns and custom components.
---

# Liquid Glass

Build a reusable visual system that bends the background through a translucent surface. Expose it as a component or utility that can wrap arbitrary content and fit into the existing frontend stack.

In this project the reference implementation lives in `src/components/LiquidGlass/` (`LiquidGlass.tsx`, `glassRenderer.ts`, `shaders.ts`). Reuse it instead of creating a new one.

## Rendering

- Build the glass surface with CSS. Use a translucent tint, a thin edge highlight, and a soft shadow. Use backdrop blur sparingly to preserve visible detail.
- Add optical refraction with a WebGL shader or an SVG displacement filter where the target browser supports the chosen composition. Use a displacement map to warp the backdrop pixels, with stronger distortion near curved edges and a calmer center.
- In WebGL, use a sampleable backdrop source such as an image or a canvas texture. For arbitrary DOM content behind the glass, verify whether the SVG approach can distort that backdrop in the target browser. Use the CSS fallback when the backdrop cannot be sampled or displaced.
- Add a small RGB channel offset near the edge to simulate chromatic dispersion. Keep text, icons, and controls in a separate, undistorted foreground layer.

## JavaScript and TypeScript

- Use TypeScript in TypeScript projects and plain JavaScript in JavaScript projects. Follow the project's existing component conventions.
- Expose options for corner radius, tint, opacity, blur, refraction strength, and RGB separation. Provide defaults that work across multiple component sizes.
- Use `ResizeObserver` to update the displacement geometry when a surface changes size. Render on demand for static surfaces and use `requestAnimationFrame` only while the effect is changing.
- Clean up observers, listeners, animation frames, and graphics resources when a surface is removed.

## Accessibility and fallback

- Keep the component readable over both light and dark backgrounds. Preserve keyboard focus and pointer interaction through decorative layers.
- Respect `prefers-reduced-motion` by disabling pointer-driven or animated distortion while preserving the static glass appearance.
- Provide a CSS fallback with tint, edge highlights, and optional `backdrop-filter`. Use a sufficiently opaque tint when backdrop filtering is unavailable.

## Pointer-driven optical aberration

Use JavaScript to make each glass surface respond to the pointer. As the pointer moves, shift a localized region of refraction and subtle chromatic dispersion toward the nearest part of the glass edge. Apply this behavior to cards, navigation bars, dropdowns, buttons, and panels through the same reusable component or utility.

1. On `pointermove`, convert `clientX` and `clientY` to normalized coordinates relative to the glass surface. Store the latest coordinates and schedule at most one `requestAnimationFrame` update at a time.
2. Pass the pointer position to the WebGL shader as a uniform, or use it to update the displacement map or filter parameters in a supported SVG implementation.
3. Weight the displacement by distance from the pointer and proximity to the rounded edge. Keep most of the center calm. Offset the red and blue backdrop samples slightly in opposite directions to create subtle chromatic aberration.
4. Ease the effect back to its resting state on `pointerleave` or `pointercancel`. Stop scheduling frames once it settles. Keep the resting appearance on touch and when `prefers-reduced-motion` is enabled.
5. Keep text, icons, and interactive controls outside the distortion layer. An optional cursor-following highlight can share the same coordinates. When optical rendering is unavailable, retain the CSS glass surface.

## Verification

Show the same implementation on a card, a compact control, and a larger panel or background. Verify resizing, reduced motion, and the CSS fallback. To check refraction, place the glass over a photo, grid, or sharp edge and confirm that the backdrop bends near the perimeter while foreground content stays sharp. Move the cursor along the glass perimeter and check that nearby backdrop details bend, the color separation follows the pointer subtly, and foreground text stays sharp.
