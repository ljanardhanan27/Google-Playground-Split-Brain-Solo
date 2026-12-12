<div align="center">

# 🧠⚡ SPLIT BRAIN

**Race your ghost shadow across procedural 2D parkour courses while sudden Brain Shifts remix gravity, speed, and physics mid-run.**

[![Play on Google Playground](https://img.shields.io/badge/▶_Play_Now-Google_Playground-A78BFA?style=for-the-badge)](https://playground.google/game/8219975880600278180)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Genre](https://img.shields.io/badge/2D_Platformer-2E2B3F?style=for-the-badge)
![Rating](https://img.shields.io/badge/ESRB-Everyone-2E2B3F?style=for-the-badge)

<br />

<!-- Drop a gameplay GIF or screenshot here once recorded: -->
<!-- <img src="./assets/demo.gif" alt="Split Brain Gameplay" width="720" /> -->

</div>

---

## 🕹️ Overview

**Split Brain** is a fast-paced 2D procedural parkour platformer built in **TypeScript & React** on **Google Playground**. Every run pits you against your own ghost shadow through shifting obstacle courses—where lasers, gaps, and floating coins are only half the challenge. Without warning, **Brain Shifts** kick in to flip gravity, warp your speed, and force split-second adaptation.

---

## ✨ Key Features

| Feature | What It Does |
| :--- | :--- |
| **👻 Ghost Shadow Racing** | Race directly against your own previous run to shave milliseconds off your route. |
| **🔀 Sudden Brain Shifts** | Dynamic mid-run modifiers that remix gravity, movement speed, and momentum on the fly. |
| **🗺️ Procedural Courses** | Custom course generation (`courseGenerator.ts`) keeps platform layouts, coin lines, and laser hazards fresh every attempt. |
| **🎵 Dynamic Soundtrack** | Reactive audio engine (`DynamicSoundtrack.tsx`) that adapts to gameplay pacing. |
| **📱 Cross-Input Support** | Full keyboard and on-screen mobile touch controls (`TouchControls.tsx`). |
| **♿ Accessibility & Settings** | Dedicated in-game accessibility and customization modals (`AccessibilityModal.tsx`, `SettingsModal.tsx`). |
| **🏆 Leaderboard & Persistence** | Tracks personal progress via local storage (`storage.ts`) and global Playground rankings. |

---

## 🎮 How to Play

1. **Launch** the game directly in your browser on **[Google Playground](https://playground.google/game/8219975880600278180)**.
2. **Sprint & jump** past red laser hazards while collecting coins along the course.
3. **Adapt to Brain Shifts**—react immediately when gravity or speed flips mid-air.
4. **Beat your ghost shadow** and lock in a faster time on the leaderboard.

---

## 🏗️ Architecture & Project Structure

```text
Google-Playground-Split-Brain-Solo/
├── assets/                 # Sprites, audio, and game media
├── design/                 # Visual and UI design assets
├── utils/                  # Shared helper modules
├── App.tsx                 # Main game loop & application container
├── index.tsx               # Entry point
├── courseGenerator.ts      # Procedural 2D parkour level generator
├── renderer.ts             # Core 2D canvas rendering pipeline
├── SpriteRenderer.ts       # Character & object sprite rendering
├── DynamicSoundtrack.tsx   # Adaptive in-game audio system
├── TouchControls.tsx       # Mobile / touch input overlay
├── AccessibilityModal.tsx  # Accessibility toggles & options
├── SettingsModal.tsx       # Audio, controls, and gameplay settings
├── storage.ts              # Local persistence & run data
├── constants.ts            # Physics, Brain Shift, and game tuning constants
├── tv.tsx                  # Display
