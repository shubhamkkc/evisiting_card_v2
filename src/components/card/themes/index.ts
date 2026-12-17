import { theme1 } from "./theme1";
import { theme2 } from "./theme2";
import { theme3 } from "./theme3";
import { theme4 } from "./theme4";
import { theme5 } from "./theme5";
import { theme6 } from "./theme6";
import { theme7 } from "./theme7";
import { theme8 } from "./theme8";

export const themes = {
  theme1,
  theme2,
  theme3,
  theme4,
  theme5,
  theme6,
  theme7,
  theme8,
};

export type ThemeName = keyof typeof themes;

export function getTheme(name?: string | null) {
  if (name && name in themes) {
    return themes[name as ThemeName];
  }
  return themes.theme1;
}
