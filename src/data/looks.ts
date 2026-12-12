export type LookKey =
  | 'clean_girl'
  | 'latte'
  | 'siren'
  | 'soft_glam'
  | 'douyin'
  | 'strawberry'
  | 'classic_glam';

export interface MakeupLook {
  key: LookKey;
  name: string;
  shortName: string;
  subtitle: string;
  vibe: string;
  swatches: {
    blush: string;
    lip: string;
    highlight: string;
    contour: string;
  };
  placementSummary: string;
  render: {
    blushStyle:
      | 'dewy_cheek'
      | 'bronzed_drape'
      | 'hollow_contour'
      | 'sculpted_cheek'
      | 'undereye_nose'
      | 'sun_flushed'
      | 'velvet_sculpt';
    blushColor: string;
    blushOpacity: number;
    contourColor: string;
    contourOpacity: number;
    contourJawOpacity: number;
    contourNoseOpacity: number;
    eyeshadowLidColor: string;
    eyeshadowCreaseColor: string;
    eyeshadowOpacity: number;
    eyeshadowSmokyLower: boolean;
    eyeshadowShimmer: boolean;
    linerStyle:
      | 'none'
      | 'espresso_wash'
      | 'siren_fox'
      | 'winged_brown_black'
      | 'puppy'
      | 'soft_lash'
      | 'classic_black_wing';
    linerColor: string;
    linerOpacity: number;
    lipColor: string;
    lipOpacity: number;
    lipVelvetRichness: number; // 0..0.35 subtle soft-light depth for dark/vampy/ruby lips
    lipGloss: number;
    lipStyle:
      | 'sheer_gloss'
      | 'satin'
      | 'vampy_velvet'
      | 'gradient_jelly'
      | 'juicy_balm';
    highlightIntensity: number;
    highlightTint: string;
    browIntensity: number;
    browFeathered: boolean;
    innerCornerSparkle: boolean;
    aegyoSalShimmer: boolean;
    fauxFreckles: boolean;
  };
}

export const ASSETS = {
  modelLookbook: '/src/assets/images/model_lookbook_base_1797053076566.jpg',
  studioDemo: '/src/assets/images/studio_demo_portrait_1797053078417.jpg',
} as const;

export const MAKEUP_LOOKS: MakeupLook[] = [
  {
    key: 'clean_girl',
    name: 'Clean Girl',
    shortName: 'Clean Girl',
    subtitle: 'Soft Taupe Sculpt & Dewy Peach',
    vibe: 'Soft warm-taupe nose and cheek contour, brushed feathered brows, sheer dewy peach-nude gloss, and luminous pearl cheekbone highlight.',
    swatches: {
      blush: '#DFA89C',
      lip: '#DFA092',
      highlight: '#FFF6EB',
      contour: '#9E7F70',
    },
    placementSummary: 'Warm-taupe nose & cheek contour · Feathered brows · Dewy peach gloss',
    render: {
      blushStyle: 'dewy_cheek',
      blushColor: '#DFA89C',
      blushOpacity: 0.24,
      contourColor: '#8C6E5F',
      contourOpacity: 0.28,
      contourJawOpacity: 0.2,
      contourNoseOpacity: 0.28,
      eyeshadowLidColor: '#F5E4D6',
      eyeshadowCreaseColor: '#B59684',
      eyeshadowOpacity: 0.24,
      eyeshadowSmokyLower: false,
      eyeshadowShimmer: true,
      linerStyle: 'none',
      linerColor: '#2E221D',
      linerOpacity: 0,
      lipColor: '#DFA092',
      lipOpacity: 0.36,
      lipVelvetRichness: 0,
      lipGloss: 0.88,
      lipStyle: 'sheer_gloss',
      highlightIntensity: 0.9,
      highlightTint: '#FFF7EC',
      browIntensity: 0.32,
      browFeathered: true,
      innerCornerSparkle: false,
      aegyoSalShimmer: false,
      fauxFreckles: false,
    },
  },
  {
    key: 'latte',
    name: 'Espresso Latte',
    shortName: 'Espresso Latte',
    subtitle: 'Bronzed Espresso & Caramel Satin',
    vibe: 'Heavy bronzed espresso contour across cheekbones, jawline, and nose bridge, rich matte dark-brown smoky eyeshadow, and warm caramel-nude satin lips.',
    swatches: {
      blush: '#A35C42',
      lip: '#944E39',
      highlight: '#F3D6B0',
      contour: '#6E3B26',
    },
    placementSummary: 'Espresso cheek, jaw & nose contour · Dark-brown smoky lid · Caramel satin lip',
    render: {
      blushStyle: 'bronzed_drape',
      blushColor: '#A35C42',
      blushOpacity: 0.32,
      contourColor: '#6E3B26',
      contourOpacity: 0.44,
      contourJawOpacity: 0.38,
      contourNoseOpacity: 0.4,
      eyeshadowLidColor: '#6E402D',
      eyeshadowCreaseColor: '#3D2016',
      eyeshadowOpacity: 0.56,
      eyeshadowSmokyLower: true,
      eyeshadowShimmer: false,
      linerStyle: 'espresso_wash',
      linerColor: '#2F170F',
      linerOpacity: 0.8,
      lipColor: '#944E39',
      lipOpacity: 0.6,
      lipVelvetRichness: 0.14,
      lipGloss: 0.48,
      lipStyle: 'satin',
      highlightIntensity: 0.52,
      highlightTint: '#FADBB4',
      browIntensity: 0.28,
      browFeathered: false,
      innerCornerSparkle: false,
      aegyoSalShimmer: false,
      fauxFreckles: false,
    },
  },
  {
    key: 'siren',
    name: 'Dark Siren',
    shortName: 'Dark Siren',
    subtitle: 'Charcoal Smoke & Cherry Vamp',
    vibe: 'Deep charcoal-espresso smoky eyeshadow smoked into the outer V, razor-sharp elongated black fox-eye winged liner, chiseled cool-taupe contour, and deep dark-cherry vampy lips.',
    swatches: {
      blush: '#8A565D',
      lip: '#591326',
      highlight: '#ECE8F0',
      contour: '#5C4944',
    },
    placementSummary: 'Outer-V charcoal smoke · Razor fox-eye wing · Cool-taupe chisel · Cherry vamp',
    render: {
      blushStyle: 'hollow_contour',
      blushColor: '#8A565D',
      blushOpacity: 0.22,
      contourColor: '#5C4944',
      contourOpacity: 0.46,
      contourJawOpacity: 0.4,
      contourNoseOpacity: 0.42,
      eyeshadowLidColor: '#43383E',
      eyeshadowCreaseColor: '#1C171A',
      eyeshadowOpacity: 0.68,
      eyeshadowSmokyLower: true,
      eyeshadowShimmer: false,
      linerStyle: 'siren_fox',
      linerColor: '#0B0B0D',
      linerOpacity: 0.94,
      lipColor: '#591326',
      lipOpacity: 0.72,
      lipVelvetRichness: 0.3,
      lipGloss: 0.12,
      lipStyle: 'vampy_velvet',
      highlightIntensity: 0.46,
      highlightTint: '#F2EFF7',
      browIntensity: 0.36,
      browFeathered: false,
      innerCornerSparkle: false,
      aegyoSalShimmer: false,
      fauxFreckles: false,
    },
  },
  {
    key: 'soft_glam',
    name: 'Bronzed Soft Glam',
    shortName: 'Bronzed Soft Glam',
    subtitle: 'Bronze-Gold Lid & Rosewood Satin',
    vibe: 'Sculpted warm contour, shimmering bronze-gold lid with dark brown outer crease, winged brown-black liner, and toasted rosewood satin lips.',
    swatches: {
      blush: '#B86E69',
      lip: '#A6525E',
      highlight: '#F6DFC0',
      contour: '#7D4938',
    },
    placementSummary: 'Warm bronze contour · Bronze-gold lid & dark crease · Toasted rosewood satin',
    render: {
      blushStyle: 'sculpted_cheek',
      blushColor: '#B86E69',
      blushOpacity: 0.28,
      contourColor: '#7D4938',
      contourOpacity: 0.4,
      contourJawOpacity: 0.34,
      contourNoseOpacity: 0.34,
      eyeshadowLidColor: '#C99660',
      eyeshadowCreaseColor: '#4A2A1E',
      eyeshadowOpacity: 0.54,
      eyeshadowSmokyLower: true,
      eyeshadowShimmer: true,
      linerStyle: 'winged_brown_black',
      linerColor: '#241714',
      linerOpacity: 0.86,
      lipColor: '#A6525E',
      lipOpacity: 0.58,
      lipVelvetRichness: 0.15,
      lipGloss: 0.42,
      lipStyle: 'satin',
      highlightIntensity: 0.72,
      highlightTint: '#FCE7C8',
      browIntensity: 0.28,
      browFeathered: false,
      innerCornerSparkle: false,
      aegyoSalShimmer: false,
      fauxFreckles: false,
    },
  },
  {
    key: 'douyin',
    name: 'Douyin Editorial',
    shortName: 'Douyin Editorial',
    subtitle: 'Rose-Petal Wash & Champagne Glimmer',
    vibe: 'Soft diffused rose-petal under-eye and cheek wash, bright champagne aegyo-sal & inner-corner shimmer, delicate puppy-wing liner, and glossy bitten berry gradient lips.',
    swatches: {
      blush: '#E87A96',
      lip: '#C93B5B',
      highlight: '#FFF1E8',
      contour: '#A88488',
    },
    placementSummary: 'Diffused rose under-eye · Champagne aegyo-sal · Puppy wing · Bitten berry lip',
    render: {
      blushStyle: 'undereye_nose',
      blushColor: '#E87A96',
      blushOpacity: 0.36,
      contourColor: '#9C7A7E',
      contourOpacity: 0.22,
      contourJawOpacity: 0.18,
      contourNoseOpacity: 0.26,
      eyeshadowLidColor: '#F5C4D0',
      eyeshadowCreaseColor: '#B36C7E',
      eyeshadowOpacity: 0.34,
      eyeshadowSmokyLower: false,
      eyeshadowShimmer: true,
      linerStyle: 'puppy',
      linerColor: '#2E1C1F',
      linerOpacity: 0.74,
      lipColor: '#C93B5B',
      lipOpacity: 0.58,
      lipVelvetRichness: 0.08,
      lipGloss: 0.88,
      lipStyle: 'gradient_jelly',
      highlightIntensity: 0.82,
      highlightTint: '#FFF2EA',
      browIntensity: 0.18,
      browFeathered: false,
      innerCornerSparkle: true,
      aegyoSalShimmer: true,
      fauxFreckles: false,
    },
  },
  {
    key: 'strawberry',
    name: 'Sunlit Berry',
    shortName: 'Sunlit Berry',
    subtitle: 'Terracotta-Berry Flush & Freckles',
    vibe: 'Sun-kissed terracotta-berry flush swept across cheeks and nose bridge, micro-blurred natural freckles, and a juicy tinted berry lip balm.',
    swatches: {
      blush: '#D9556C',
      lip: '#CC3752',
      highlight: '#FFEDE8',
      contour: '#9B6B65',
    },
    placementSummary: 'Terracotta-berry cheek & nose sweep · Micro-blurred freckles · Juicy berry balm',
    render: {
      blushStyle: 'sun_flushed',
      blushColor: '#D9556C',
      blushOpacity: 0.38,
      contourColor: '#8F625C',
      contourOpacity: 0.24,
      contourJawOpacity: 0.18,
      contourNoseOpacity: 0.22,
      eyeshadowLidColor: '#E6A09E',
      eyeshadowCreaseColor: '#9E5856',
      eyeshadowOpacity: 0.28,
      eyeshadowSmokyLower: false,
      eyeshadowShimmer: false,
      linerStyle: 'soft_lash',
      linerColor: '#331E1E',
      linerOpacity: 0.48,
      lipColor: '#CC3752',
      lipOpacity: 0.56,
      lipVelvetRichness: 0.08,
      lipGloss: 0.86,
      lipStyle: 'juicy_balm',
      highlightIntensity: 0.68,
      highlightTint: '#FFF0EC',
      browIntensity: 0.24,
      browFeathered: true,
      innerCornerSparkle: false,
      aegyoSalShimmer: false,
      fauxFreckles: true,
    },
  },
  {
    key: 'classic_glam',
    name: 'Velvet Noir & Ruby',
    shortName: 'Velvet Noir & Ruby',
    subtitle: 'Sculpted Taupe & Ruby Velvet',
    vibe: 'Matte taupe-ivory sculpted cheek and jawline contour, defined dark-espresso crease with crisp black winged liner, and rich velvet ruby-crimson lips.',
    swatches: {
      blush: '#B87B7A',
      lip: '#9E1426',
      highlight: '#FBF1E6',
      contour: '#6B534E',
    },
    placementSummary: 'Taupe-ivory cheek & jaw sculpt · Espresso crease & black wing · Velvet ruby lip',
    render: {
      blushStyle: 'velvet_sculpt',
      blushColor: '#B87B7A',
      blushOpacity: 0.24,
      contourColor: '#6B534E',
      contourOpacity: 0.42,
      contourJawOpacity: 0.38,
      contourNoseOpacity: 0.36,
      eyeshadowLidColor: '#DEC9B8',
      eyeshadowCreaseColor: '#462E29',
      eyeshadowOpacity: 0.48,
      eyeshadowSmokyLower: true,
      eyeshadowShimmer: false,
      linerStyle: 'classic_black_wing',
      linerColor: '#0E0E12',
      linerOpacity: 0.94,
      lipColor: '#9E1426',
      lipOpacity: 0.72,
      lipVelvetRichness: 0.28,
      lipGloss: 0.24,
      lipStyle: 'vampy_velvet',
      highlightIntensity: 0.54,
      highlightTint: '#FCF3E8',
      browIntensity: 0.34,
      browFeathered: false,
      innerCornerSparkle: false,
      aegyoSalShimmer: false,
      fauxFreckles: false,
    },
  },
];

export function getLookByKey(key: string): MakeupLook {
  return MAKEUP_LOOKS.find((l) => l.key === key) || MAKEUP_LOOKS[0];
}
