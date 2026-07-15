# GFX Look V5.1.2

Mobile-first React/Vite image and video look-development studio with local ONNX processing.

## New: Interactive Feedback

- Pixel-based image analysis at a performance-safe preview resolution
- Brightness, saturation, color-temperature and contrast analysis
- Automatic selection and weighting of two built-in 3D LUTs
- Mathematical LUT interpolation
- Procedural brightness, contrast and saturation baked into the generated LUT
- Live preview and standards-compatible `.cube` export

## Development

```bash
npm ci
npm run dev
```

## Production build

```bash
npm run build
npm run preview
```

## Smart Look Rendering

V5.1.3 renders generated LUT recipes with trilinear 3D interpolation. Generator slider changes regenerate the LUT automatically after a short debounce. The dedicated Smart PNG action renders the original image at full resolution using the exact same generated LUT.
