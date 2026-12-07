import type { ElectrobunConfig } from "electrobun";

export default {
  app: {
    name: "NoteBook",
    identifier: "com.notebook.desktop",
    version: "0.1.4",
    description: "Personal notes and knowledge workspace",
  },
  runtime: {
    exitOnLastWindowClosed: true,
  },
  build: {
    mainProcess: "bun",
    bun: {
      entrypoint: "src/bun/index.ts",
    },
    copy: {
      "web-dist": "views/web",
      "assets/icon.ico": "views/web/app.ico",
    },
    watchIgnore: ["web-dist/**", "build/**", "artifacts/**"],
    mac: {
      bundleCEF: false,
    },
    linux: {
      bundleCEF: false,
      icon: "assets/icon.png",
    },
    win: {
      bundleCEF: false,
      icon: "assets/icon.ico",
    },
  },
} satisfies ElectrobunConfig;
