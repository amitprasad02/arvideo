# WebAR Image Tracking App

A React-based Web Augmented Reality application using MindAR and A-Frame for image tracking with video overlay.

## Features

- Image tracking using MindAR
- Video playback on detected target
- Start/Stop AR controls
- Flip camera between front and back
- Mute/Unmute toggle for video audio
- Mobile-friendly responsive design
- Auto-pause video when target is lost
- Auto-play video when target is found
- HTTPS-ready for production deployment

## Prerequisites

Before running this app, you need to prepare two assets:

### 1. Target Image File (targets.mind)

This is a compiled image tracking file that MindAR uses to detect your target image.

**How to create targets.mind:**

1. Visit the MindAR Image Tracking Compiler:
   https://hiukim.github.io/mind-ar-js-doc/tools/compile

2. Upload your target image (JPG/PNG)
   - Use a high-contrast image with distinct features
   - Recommended size: 1024x1024 or similar
   - Avoid plain colors or repetitive patterns

3. Click "Start" to compile
4. Download the generated `targets.mind` file
5. Place it in the `/public` folder of this project

### 2. Video File (video0.mp4)

This is the video that will play when the target image is detected.

**Requirements:**

- Format: MP4 (H.264 codec recommended)
- Recommended aspect ratio: 16:9
- Keep file size reasonable for web (under 10MB recommended)
- Place it in the `/public` folder of this project

## Installation

```bash
npm install
```

## Required Assets Structure

```
public/
├── targets.mind    (your compiled target image)
└── video0.mp4      (your video file)
```

## Development

```bash
npm run dev
```

## Production Build

```bash
npm run build
```

## Important Notes

### HTTPS Requirement

WebAR requires HTTPS in production because it accesses the device camera. For development:
- `localhost` works without HTTPS
- For testing on mobile devices, use HTTPS or tools like ngrok

### Camera Permissions

The app will request camera permissions when you click "Start AR". Make sure to:
- Grant camera access when prompted
- Use HTTPS in production environments
- Test on the actual device (mobile/tablet) for best results

### Browser Compatibility

Works best on:
- Chrome/Safari on iOS (Safari recommended)
- Chrome on Android
- Modern desktop browsers with webcam

### Usage Tips

1. Click "Start AR" to initialize the camera
2. Point your device at the target image
3. When detected, the video will automatically play
4. Use "Flip Camera" to switch between front/back cameras
5. Use "Mute" to toggle video audio
6. Click "Stop AR" to release the camera

### Troubleshooting

**Video doesn't play:**
- Ensure video0.mp4 is in the /public folder
- Check browser console for errors
- Verify the video format is compatible (MP4/H.264)

**Target not detected:**
- Ensure targets.mind is in the /public folder
- Use good lighting conditions
- Keep the camera steady
- Make sure the target image is clearly visible
- Try adjusting the distance from the target

**Camera doesn't start:**
- Check camera permissions in browser settings
- Ensure you're using HTTPS (or localhost for dev)
- Try a different browser
- Check if another app is using the camera

## Customization

### Change Video or Target

Replace the files in `/public`:
- `targets.mind` - your new compiled target
- `video0.mp4` - your new video

### Adjust Video Size/Position

Edit the `<a-video>` element in `src/components/WebAR.tsx`:

```tsx
<a-video
  src="#ar-video"
  position="0 0 0"    // X Y Z position
  height="1"          // Height
  width="1.778"       // Width (16:9 ratio)
  rotation="0 0 0"    // X Y Z rotation
/>
```

### Add Multiple Targets

To track multiple images:

1. Compile multiple images into one targets.mind file
2. Add multiple `<a-entity>` elements with different `targetIndex`:

```tsx
<a-entity mindar-image-target="targetIndex: 0" target-handler>
  <a-video src="#ar-video" .../>
</a-entity>

<a-entity mindar-image-target="targetIndex: 1" target-handler>
  <a-video src="#another-video" .../>
</a-entity>
```

## Tech Stack

- React 18
- TypeScript
- MindAR (Image Tracking)
- A-Frame (WebXR Framework)
- TailwindCSS (Styling)
- Vite (Build Tool)

## License

MIT
