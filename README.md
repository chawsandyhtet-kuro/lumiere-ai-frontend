# LUMIÈRE.AI — Virtual Makeup & Facial Proportion Studio

LUMIÈRE.AI is a real-time computer vision beauty studio that previews 7 signature makeup aesthetics live on your face and analyzes your facial proportions, undertone, and seasonal color palette.

## Features
- **Live 60fps AR Makeup Mirror:** Real-time facial landmark tracking (`@mediapipe/tasks-vision`) rendering blended contour, eyeshadow, eyeliner, blush, and lip finishes across 7 signature looks (*Clean Girl, Espresso Latte, Dark Siren, Bronzed Soft Glam, Douyin Editorial, Sunlit Berry,* and *Velvet Noir & Ruby*).
- **Facial Geometry & Proportion Analysis:** Measures facial structure ratios to generate personalized placement "Do's & Don'ts" for blush, contour, highlight, and liner.
- **CIELAB Skin Undertone & Color Season Engine:** Extracts true skin undertone and color season from sampled facial regions to recommend harmonious blush, lip, highlight, and contour hex shades.
- **Photo Upload & Studio Rendering:** Supports live webcam capture, photo uploads, and server-side OpenCV rendering.

## Tech Stack
- **Frontend:** React, TypeScript, Tailwind CSS, HTML5 Canvas, MediaPipe FaceLandmarker
- **Backend:** Python, FastAPI, OpenCV, MediaPipe, scikit-learn (CIELAB K-Means clustering)
- **Deployment:** Vercel (Frontend) & Render (FastAPI Docker Backend)

## Live API
- Backend Service: `https://lumiere-ai-backend.onrender.com`
