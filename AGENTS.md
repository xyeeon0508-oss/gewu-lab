# GeWu Lab (格物云实验) Engineering Rules

Always read `ARCHITECTURE.md` before modifying code or adding apparatus/engines.

## Non-Negotiable Constraints
1. **Strict Engine Isolation**: All physics equations live exclusively in `src/renderer/src/engines/{circuit,mechanics,optics,thermo,modern}/`. Never place physics formulas inside React/Konva UI components.
2. **Protocol-First Apparatus**: Every apparatus must implement `ApparatusDefinition` (`src/renderer/src/core/types.ts`) and register via `apparatusRegistry` (`src/renderer/src/core/registry.ts`). UI panels must remain generic and schema-driven.
3. **Electron Security & Dual-Mode Storage**: Keep `contextIsolation: true` and `nodeIntegration: false`. Route all `.gewu` file operations through `StorageService` (`src/renderer/src/services/storage.ts`) so both Electron and browser preview work seamlessly.
4. **Classroom & Precision Standards**: Support classroom projection mode (large readable HUD values) and keep mechanics/physics calculations accurate to textbook standards (with optional configurable measurement noise).
5. **Verification Gate**: Every engine or core change must pass `npm.cmd run test`, `npm.cmd run typecheck`, and `npm.cmd run build`.
