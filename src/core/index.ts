// @c64/core — API isomorfa senza dipendenze da React, DOM o Vite (?raw)
export * from './c64Types';
export * from '../data/legoRegistry';
export * from '../utils/acmeAssembler';
export * from '../utils/acmeErrorTranslator';
export * from '../utils/c64Emulator';
export * from '../utils/c64Utils';
export * from '../utils/d64Builder';
export * from '../utils/crtBuilder';
export * from '../utils/legoCodegen';
export {
  MIN_SUPPORTED_ENGINE_VERSION,
  checkManifestCompatibility,
  validateManifest,
  type ManifestCompatibilityReport,
  type ManifestValidationIssue,
  type ManifestValidationResult,
} from '../utils/manifestValidator';
export * from '../utils/c64AssetIR';
