export type GameFamilyId =
  | 'shooter'
  | 'platformer'
  | 'crosser'
  | 'paddle'
  | 'arcade'
  | 'breakout'
  | 'puzzle'
  | 'scrolling-shooter'
  | 'maze'
  | 'scrolling-platformer'
  | 'racing'
  | 'adventure'
  | 'sports';

export type LegoTemplateId =
  | 'space-shooter'
  | 'platformer-25m'
  | 'river-crosser'
  | 'pong-arena'
  | 'minimal-arcade'
  | 'brick-breaker'
  | 'puzzle-blocks'
  | 'scrolling-shooter'
  | 'maze-collector'
  | 'scrolling-platformer'
  | 'top-down-racing'
  | 'top-down-adventure'
  | 'sports-combat';

export type LegoComponentType =
  | 'PlayerEntity'
  | 'PlatformerPlayer'
  | 'SwarmSpawner'
  | 'TrafficPool'
  | 'CpuPaddle'
  | 'BallEntity'
  | 'ProjectileEmitter'
  | 'ScoreHUD';

export type LegoRuleTrigger =
  | 'on_fire'
  | 'on_collision_player_enemy'
  | 'on_reach_goal'
  | 'on_timer_tick'
  | 'on_pickup'
  | 'on_game_over';

export type LegoRuleActionType =
  | 'shoot_projectile'
  | 'play_sfx'
  | 'add_score'
  | 'subtract_life'
  | 'destroy_enemy'
  | 'respawn_player'
  | 'set_state'
  | 'spawn_bonus';

export interface LegoRuleAction {
  type: LegoRuleActionType;
  sfxKind?: 'laser' | 'explosion' | 'ufo' | 'blip';
  value?: number;
}

export interface LegoRule {
  id: string;
  enabled: boolean;
  label: string;
  trigger: LegoRuleTrigger;
  actions: LegoRuleAction[];
}

export interface LegoComponentInstance {
  id: string;
  type: LegoComponentType;
  label: string;
  x: number;
  y: number;
  color: number;
  spriteSlot: number;
  params: {
    speed?: number;
    inputMapping?: 'JOY_ANY' | 'JOY_2' | 'JOY_1' | 'WASD';
    movementAxis?: 'horizontal' | 'vertical' | '4way';
    pattern?: 'sine_wave' | 'march_down' | 'lane_scroll' | 'patrol' | 'ai_track';
    frequency?: number;
    count?: number;
    sfxKind?: 'laser' | 'explosion' | 'ufo' | 'blip';
    hudRow?: number;
    initialLives?: number;
    jumpImpulse?: number;
  };
}

export type AssetLicense = 'cc0' | 'cc-by' | 'cc-by-sa' | 'public-domain' | 'original' | 'unknown';

export interface LegoManifestProfile {
  family: GameFamilyId;
  subtype?: string;
  scroll: 'none' | 'horizontal' | 'vertical' | 'lanes' | '4way';
  colorMode: 'hires' | 'multicolor' | 'mixed';
  players: number;
}

export interface LegoManifestProgression {
  lives: number;
  levels: number;
  winScore?: number;
}

export interface LegoManifestAsset {
  id: string;
  kind: 'sprite' | 'charset' | 'tilemap' | 'audio';
  title: string;
  source?: string;
  author?: string;
  license: AssetLicense;
  url?: string;
}

export interface LegoManifestLevel {
  id: string;
  name: string;
  width?: number;
  height?: number;
  screenFile?: string;
}

export interface LegoManifestAudio {
  id: string;
  name: string;
  kind: 'sfx' | 'music';
  preset?: string;
  trigger?: string;
}

export interface LegoManifestCredit {
  author: string;
  role?: string;
  license: string;
  source?: string;
}

export interface LegoManifestAiMeta {
  prompt?: string;
  generator?: string;
  revision?: number;
}

export interface LegoProjectManifest {
  schemaVersion: 1 | 2;
  engineVersion?: string;
  projectName: string;
  slug: string;
  prefix: string;
  description: string;
  templateId: LegoTemplateId;
  profile?: LegoManifestProfile;
  progression?: LegoManifestProgression;
  screen: {
    borderColor: number;
    bgColor: number;
    textColor: number;
    titleLine1: string;
    titleLine2: string;
  };
  components: LegoComponentInstance[];
  rules: LegoRule[];
  assets?: LegoManifestAsset[];
  levels?: LegoManifestLevel[];
  audio?: LegoManifestAudio[];
  credits?: LegoManifestCredit[];
  ai?: LegoManifestAiMeta;
}

export interface LegoParamField {
  key: keyof LegoComponentInstance['params'];
  label: string;
  kind: 'slider' | 'select' | 'number';
  min?: number;
  max?: number;
  options?: { value: string; label: string }[];
  knowledge: {
    gameEffect: string;
    hardwareDetail: string;
    registers: string;
  };
}

export interface LegoComponentMeta {
  type: LegoComponentType;
  name: string;
  category: 'Giocatore' | 'Nemici & Pool' | 'Armi & Eventi' | 'HUD & Audio';
  summary: string;
  engineModules: string[];
  requiredFlags: string[];
  zpBytes: number;
  defaultColor: number;
  defaultSpriteSlot: number;
  defaultParams: LegoComponentInstance['params'];
  fields: LegoParamField[];
  knowledge: {
    gameEffect: string;
    hardwareDetail: string;
    registers: string;
  };
}

export interface GenreProfileSpec {
  family: GameFamilyId;
  title: string;
  defaultTemplateId: LegoTemplateId;
  summary: string;
  recommendedModules: string[];
  defaultScroll: 'none' | 'horizontal' | 'vertical' | 'lanes' | '4way';
  defaultColorMode: 'hires' | 'multicolor' | 'mixed';
  movementAxes: ('horizontal' | 'vertical' | '4way')[];
  exampleGames: string[];
}

export interface LegoTemplateSpec {
  id: LegoTemplateId;
  title: string;
  subtitle: string;
  description: string;
  engineModules: string[];
  knowledgeSummary: string;
  defaultManifest: LegoProjectManifest;
}
