import { catppuccinThemes } from "./catppuccin/generate";
import { oledTheme } from "./oled";
import type { BuiltinTheme } from "./themeFile";

export const builtinThemes: readonly BuiltinTheme[] = [
    oledTheme,
    ...catppuccinThemes,
];
