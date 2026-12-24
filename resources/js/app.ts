import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/500.css";
import "@fontsource/ibm-plex-sans-arabic/600.css";
import "@fontsource/ibm-plex-sans-arabic/700.css";
import "../css/app.css";
import { createInertiaApp } from "@inertiajs/vue3";
import { createApp, h } from "vue";
import App from "./App.vue";
import { pageResolver } from "./pages";
createInertiaApp({
    resolve: pageResolver(App),
    setup({ el, App, props, plugin }) {
        createApp({ render: () => h(App, props) })
            .use(plugin)
            .mount(el);
    },
});
