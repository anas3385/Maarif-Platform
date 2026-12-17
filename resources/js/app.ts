import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/500.css";
import "@fontsource/ibm-plex-sans-arabic/600.css";
import "@fontsource/ibm-plex-sans-arabic/700.css";
import "../css/app.css";
import { createInertiaApp } from "@inertiajs/vue3";
import { createApp, h, defineComponent } from "vue";
import App from "./App.vue";
createInertiaApp({
    resolve: (name) =>
        defineComponent({
            name: "Nebras" + name,
            inheritAttrs: false,
            setup:
                (_, { attrs }) =>
                () =>
                    h(App, { ...attrs }),
        }),
    setup({ el, App, props, plugin }) {
        createApp({ render: () => h(App, props) })
            .use(plugin)
            .mount(el);
    },
});
