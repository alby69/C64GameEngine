import { GameProject } from '../core/c64Types';
import { LegoProjectManifest, migrateManifestV1ToV2 } from '../data/legoRegistry';
import {
  extractCustomHooks,
  inferLegoManifestFromProject,
  parseLegoManifest,
  renderCustomHook,
  wizardConfigToManifest,
} from './codegen/codegenHelpers';
import { generatePongProjectFromManifest } from './codegen/pongCodegen';
import { generateStandardLegoProject } from './codegen/standardLegoCodegen';
import { generateExtendedFamilyProject } from './codegen/arcadeFamiliesCodegen';

export {
  extractCustomHooks,
  inferLegoManifestFromProject,
  parseLegoManifest,
  renderCustomHook,
  wizardConfigToManifest,
};

const EXTENDED_TEMPLATES = new Set([
  'brick-breaker',
  'puzzle-blocks',
  'scrolling-shooter',
  'maze-collector',
  'scrolling-platformer',
  'top-down-racing',
  'top-down-adventure',
  'sports-combat',
]);

/**
 * Generatore unificato: compila un manifest JSON ("Lego System") nei sorgenti ACME 6502
 * compatibili al 100% con engine.asm, allocando Zero Page ($20-$7F) e preservando gli sprite custom.
 */
export function generateProjectFromManifest(
  rawManifest: LegoProjectManifest,
  existingProject?: GameProject,
  customPlayerPixels?: number[][]
): GameProject {
  const manifest = migrateManifestV1ToV2(rawManifest);
  if (EXTENDED_TEMPLATES.has(manifest.templateId)) {
    return generateExtendedFamilyProject(manifest, existingProject, customPlayerPixels);
  }
  const hasCpuPaddle = manifest.components.some((c) => c.type === 'CpuPaddle');
  const hasBall = manifest.components.some((c) => c.type === 'BallEntity');
  if (manifest.templateId === 'pong-arena' || (hasCpuPaddle && hasBall)) {
    return generatePongProjectFromManifest(manifest, existingProject, customPlayerPixels);
  }
  return generateStandardLegoProject(manifest, existingProject, customPlayerPixels);
}
