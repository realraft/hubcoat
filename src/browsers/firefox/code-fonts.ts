/** Fonts that come with an operating system or are free, and are often used for code. Others can be typed. */
const FONTS = [
  "0xProto", "Anonymous Pro", "Cascadia Code", "Cascadia Mono", "Comic Mono", "CommitMono", "Consolas", "Courier New", "DejaVu Sans Mono",
  "DM Mono", "Fantasque Sans Mono", "Fira Code", "Fira Mono", "Geist Mono", "Hack", "Hasklig", "IBM Plex Mono", "Inconsolata",
  "Intel One Mono", "Iosevka", "JetBrains Mono", "Liberation Mono", "Lilex", "Lucida Console", "Maple Mono", "Martian Mono", "Menlo",
  "Monaco", "Monaspace Argon", "Monaspace Krypton", "Monaspace Neon", "Monaspace Radon", "Monaspace Xenon", "Monoid", "mononoki",
  "Noto Sans Mono", "Recursive Mono Linear Static", "Red Hat Mono", "Roboto Mono", "SF Mono", "Source Code Pro", "Space Mono",
  "Ubuntu Mono", "Victor Mono",
];

/** Named differently from the fonts they add symbols to. */
const NERD_FONTS = [
  "BlexMono", "CaskaydiaCove", "CaskaydiaMono", "DejaVuSansM", "FantasqueSansM", "FiraCode", "FiraMono", "GeistMono", "Hack", "Hasklug",
  "Inconsolata", "Iosevka", "JetBrainsMono", "MesloLGM", "MesloLGS", "Mononoki", "RobotoMono", "SauceCodePro", "UbuntuMono", "VictorMono",
];

export const CODE_FONTS = [
  ...FONTS, "MesloLGS NF", ...NERD_FONTS.flatMap((name) => [`${name} Nerd Font`, `${name} Nerd Font Mono`]),
];
