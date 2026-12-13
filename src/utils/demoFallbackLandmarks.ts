import type { NormalizedLandmark } from '@mediapipe/tasks-vision';

function buildDemoPortraitFallbackLandmarks(): NormalizedLandmark[] {
  // Initialize 478 MediaPipe landmarks centered on the frozen model portrait
  const lm: NormalizedLandmark[] = Array.from({ length: 478 }, () => ({
    x: 0.5,
    y: 0.48,
    z: 0,
    visibility: 1,
  }));

  const set = (idx: number, x: number, y: number, z = 0) => {
    lm[idx] = { x, y, z, visibility: 1 };
  };

  // Helper to set symmetric left/right pairs around x = 0.500
  const setPair = (leftIdx: number, rightIdx: number, lx: number, y: number, z = 0) => {
    set(leftIdx, lx, y, z);
    set(rightIdx, 1 - lx, y, z);
  };

  // --- Centerline (Forehead -> Nose -> Lips -> Chin) ---
  set(10, 0.5, 0.188); // Hairline top
  set(151, 0.5, 0.258); // Forehead center
  set(197, 0.5, 0.425); // Nose bridge top
  set(195, 0.5, 0.486); // Nose bridge mid
  set(4, 0.5, 0.530); // Nose tip
  set(2, 0.5, 0.560); // Sub-nasal
  set(0, 0.5, 0.604); // Cupid's bow center
  set(13, 0.5, 0.6285); // Upper inner lip center
  set(14, 0.5, 0.6315); // Lower inner lip center
  set(17, 0.5, 0.660); // Lower outer lip bottom
  set(199, 0.5, 0.692); // Chin center
  set(152, 0.5, 0.720); // Chin bottom

  // --- Face Oval Perimeter (Right half pairs with Left half) ---
  setPair(109, 338, 0.435, 0.198);
  setPair(67, 297, 0.372, 0.218);
  setPair(103, 332, 0.312, 0.248);
  setPair(54, 284, 0.264, 0.290);
  setPair(21, 251, 0.228, 0.338);
  setPair(162, 389, 0.210, 0.378);
  setPair(127, 356, 0.204, 0.412);
  setPair(234, 454, 0.202, 0.448); // Tragus / outer cheek
  setPair(93, 323, 0.214, 0.496);
  setPair(132, 361, 0.232, 0.544);
  setPair(58, 288, 0.258, 0.588);
  setPair(172, 397, 0.290, 0.628);
  setPair(136, 365, 0.332, 0.662);
  setPair(150, 379, 0.374, 0.688);
  setPair(149, 378, 0.414, 0.704);
  setPair(176, 400, 0.448, 0.713);
  setPair(148, 377, 0.476, 0.718);

  // --- Temples, Cheekbones & Nose Sides ---
  setPair(71, 301, 0.258, 0.335); // Temple
  setPair(116, 345, 0.278, 0.492); // High cheekbone
  setPair(117, 346, 0.298, 0.472); // Highlight peak
  setPair(118, 347, 0.340, 0.474); // Under-eye mid
  setPair(119, 348, 0.376, 0.470); // Under-eye inner
  setPair(50, 280, 0.312, 0.522); // Cheek apple
  setPair(147, 376, 0.268, 0.538); // Hollow outer cheek
  setPair(205, 425, 0.352, 0.545); // Mid cheek contour
  setPair(187, 411, 0.312, 0.574); // Lower cheek contour

  setPair(193, 417, 0.464, 0.428); // Nose bridge side top
  setPair(196, 419, 0.462, 0.475); // Nose bridge side mid
  setPair(219, 439, 0.446, 0.528); // Nostril wing

  // --- Eyebrows (Anchored directly onto real brow hairs) ---
  setPair(70, 300, 0.272, 0.377);
  setPair(63, 293, 0.312, 0.363);
  setPair(105, 334, 0.356, 0.358);
  setPair(66, 296, 0.400, 0.364);
  setPair(107, 336, 0.432, 0.373);
  setPair(55, 285, 0.430, 0.381);
  setPair(65, 295, 0.398, 0.373);
  setPair(52, 282, 0.356, 0.369);
  setPair(53, 283, 0.314, 0.373);
  setPair(46, 276, 0.276, 0.384);

  // --- True Upper Eye Rim / Eyelid Margin (Inner -> Outer, hugging top of iris & sclera) ---
  setPair(133, 362, 0.425, 0.433);
  setPair(173, 398, 0.410, 0.426);
  setPair(157, 384, 0.395, 0.420);
  setPair(158, 385, 0.380, 0.4165);
  setPair(159, 386, 0.365, 0.4155);
  setPair(160, 387, 0.348, 0.4165);
  setPair(161, 388, 0.332, 0.420);
  setPair(246, 466, 0.317, 0.4255);
  setPair(33, 263, 0.306, 0.431);

  // --- Eye Lower Lash Rim (Inner -> Outer, hugging bottom of iris & sclera) ---
  setPair(155, 382, 0.412, 0.436);
  setPair(154, 381, 0.396, 0.438);
  setPair(153, 380, 0.380, 0.4395);
  setPair(145, 374, 0.365, 0.440);
  setPair(144, 373, 0.349, 0.439);
  setPair(163, 390, 0.333, 0.437);
  setPair(7, 249, 0.319, 0.434);

  // --- Eye Socket / Crease Zone (Above the upper lid for eyeshadow shading) ---
  setPair(130, 359, 0.296, 0.430);
  setPair(226, 446, 0.298, 0.418);
  setPair(247, 467, 0.312, 0.405);
  setPair(30, 260, 0.330, 0.398);
  setPair(29, 259, 0.348, 0.394);
  setPair(27, 257, 0.368, 0.393);
  setPair(28, 258, 0.388, 0.397);
  setPair(56, 286, 0.408, 0.406);
  setPair(190, 414, 0.422, 0.420);

  // --- Lips Outer Loop ---
  setPair(61, 291, 0.404, 0.629);
  setPair(185, 409, 0.427, 0.619);
  setPair(40, 270, 0.449, 0.610);
  setPair(39, 269, 0.469, 0.603);
  setPair(37, 267, 0.486, 0.600);
  setPair(146, 375, 0.426, 0.640);
  setPair(91, 321, 0.447, 0.649);
  setPair(181, 405, 0.468, 0.656);
  setPair(84, 314, 0.486, 0.659);

  // --- Lips Inner Loop ---
  setPair(78, 308, 0.416, 0.629);
  setPair(191, 324, 0.437, 0.629);
  setPair(80, 318, 0.457, 0.6285);
  setPair(81, 402, 0.476, 0.6285);
  setPair(82, 317, 0.488, 0.6285);
  setPair(95, 324, 0.437, 0.631);
  setPair(88, 318, 0.457, 0.6315);
  setPair(178, 402, 0.476, 0.6315);
  setPair(87, 317, 0.488, 0.6315);

  // Set exact distinct right inner lower lip landmarks so 324/318/402/317 don't overwrite upper inner
  set(324, 0.563, 0.631);
  set(318, 0.543, 0.6315);
  set(402, 0.524, 0.6315);
  set(317, 0.512, 0.6315);
  set(415, 0.563, 0.629);
  set(310, 0.543, 0.6285);
  set(311, 0.524, 0.6285);
  set(312, 0.512, 0.6285);

  return lm;
}

export const DEMO_PORTRAIT_FALLBACK_LANDMARKS: NormalizedLandmark[] =
  buildDemoPortraitFallbackLandmarks();
