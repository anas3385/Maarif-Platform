import { defineConfig } from "@playwright/test";
import chromium from "@sparticuz/chromium";
export default defineConfig({
    testDir: "tests/browser",
    timeout: 150000,
    workers: 1,
    use: {
        baseURL: "http://127.0.0.1:8137",
        launchOptions: process.env.CLOUD_CHROME
            ? {
                  executablePath: process.env.CLOUD_CHROME,
                  args: process.env.CLOUD_CHROME_SINGLE_PROCESS
                      ? chromium.args
                      : chromium.args.filter((a) => a !== "--single-process"),
              }
            : {},
    },
    webServer: {
        command: "php -S 127.0.0.1:8137 -t public",
        url: "http://127.0.0.1:8137/up",
        stdout: "ignore",
        stderr: "ignore",
    },
});
