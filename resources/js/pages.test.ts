import { expect, test } from "vitest";
import { defineComponent } from "vue";
import { pageResolver } from "./pages";

test("reuses the page wrapper so a redirect back keeps form state and errors", () => {
    const resolve = pageResolver(defineComponent({ render: () => null }));
    const login = resolve("login");
    expect(resolve("login")).toBe(login);
    expect(resolve("join")).not.toBe(login);
    expect((login as { name?: string }).name).toBe("Nebraslogin");
});
