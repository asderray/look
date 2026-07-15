# V5.2.2 Startscreen & Footer Polish

- Removed only the “Dein Look. Deine Vision.” hero headline and its description from the start page.
- Kept ONNX READY, GPU ACCELERATED and LOCAL PROCESSING unchanged.
- Added a compact Media World Design footer with linked logo and brand name.
- All editor and Frame Studio Pro functionality remains unchanged.

# V5.2.1 Frame Studio Pro

- Modern gradient, neon, glass, minimal, double and cinema frames
- Live controls for thickness, radius, opacity, angle, glow and inset
- Two editable gradient colors
- Identical preview and export rendering

# GFX Look V5.2.0

- Complete modern start-screen rebuild.
- Equal-size 50/50 Image and Video project cards.
- Image-free blue and violet gradient design.
- New SVG icon circles, format chips, action arrows, capability strip and privacy footer.
- Responsive mobile sizing with identical card dimensions.

# V5.1.8 Creative Studio Pro Fix

- Light FX intensity no longer changes opacity at the same time.
- New Light FX presets start at full opacity for a direct visible response.
- Glow, Lens Flare and Anamorphic effects are larger and substantially stronger.
- Light FX use additive light compositing for clearer highlights.
- Retouch smoothing, softness, sharpness, eye, teeth, warmth, brightness and face controls now have a visibly stronger range.
- Live preview remains connected to all Light FX and Retouch state changes.

# Changelog

## [5.1.7] - Retouch, Bokeh & Interactive Light FX

### Added
- Pixel-accurate Spot Heal and selective Skin Smooth brushes.
- High-resolution retouch working canvas used by preview and export.
- Smooth depth-of-field/bokeh renderer with draggable focus point.
- Lens Flare, Anamorphic Streak and Volumetric Glow effects.
- Direct on-canvas controllers for focus and light position.

### Changed
- Mobile-safe multi-resolution blur replaces expensive per-pixel disk sampling.
- Retouch coordinates are normalized and mapped to original image pixels.

## [5.1.7] - 2026-07-15
### Added
- WebGL2 GPU rendering with native 3D LUT textures.
- GPU capability and texture-size guards.
- Automatic CPU fallback for unsupported devices.

# Changelog

## [5.1.3] - 2026-07-15

### Added
- Dedicated trilinear Smart Look renderer with LUT domain support.
- Cooperative full-resolution Smart PNG export.
- Automatic debounced LUT regeneration when Generator sliders change.

### Changed
- Preview and dedicated Smart export use the same generated LUT data.

## [5.1.2] - 2026-07-15

### Added
- Tactile press animation and visual pulse for every interactive button.
- Stronger hover, active, selected and keyboard-focus states.
- Optional short device vibration where the browser supports it.
- Clear disabled-state styling and enhanced primary-action depth.

### Changed
- Footer tools, generator actions and primary controls now provide immediate interaction feedback.

## [5.1.1] - 2026-07-15

### Added
- Smart image-analysis engine for luminance, saturation, color temperature, dominant color and contrast spread.
- Mathematical interpolation between two compatible 3D LUTs.
- Procedural brightness, contrast and saturation adjustments baked into generated LUT data.
- Automatic LUT recommendation and weighting based on image analysis.
- Smart Generator controls, live application and `.cube` export.

### Changed
- Generator now combines algorithmic adjustment presets with real 3D-LUT generation.

### Fixed
- Added strict LUT validation and safe numeric clamping.
