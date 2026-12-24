import { defineComponent, h, type Component, type DefineComponent } from "vue";

// Every Inertia page renders the same root component. The wrapper for each page
// name is created once and reused: a fresh wrapper on every visit makes Vue
// remount the page, which drops useForm state and the validation errors that
// Inertia returns when the server redirects back to the same page.
export function pageResolver(root: Component) {
    const pages = new Map<string, DefineComponent>();
    return (name: string): DefineComponent => {
        let page = pages.get(name);
        if (!page) {
            page = defineComponent({
                name: "Nebras" + name,
                inheritAttrs: false,
                setup:
                    (_, { attrs }) =>
                    () =>
                        h(root, { ...attrs }),
            });
            pages.set(name, page);
        }
        return page;
    };
}
