export { icons, iconFor } from "./icons";
export const sizeWords = { small: 12, normal: 16, large: 24, huge: 32, giant: 48 } as const;
export const colorNames = ["teal", "amber", "red", "blue", "purple", "coral", "green", "pink", "gray", "white", "black"] as const;
export { signal, effect, computed, batch, untrack, root, onCleanup } from "./signals";
export type { Signal } from "./signals";
export * from "./app";
export { offerInstall } from "./install";
