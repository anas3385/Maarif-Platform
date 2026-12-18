<script setup lang="ts">
import { onMounted, ref } from "vue";
import { api } from "../rooms";

type Quiet = { timezone: string; quiet_start: string; quiet_end: string };
const quiet = ref<Quiet>({
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    quiet_start: "22:00",
    quiet_end: "07:00",
});
const enabled = ref(false);
const busy = ref(false);
const message = ref("");
async function run(operation: () => Promise<void>) {
    if (busy.value) return;
    busy.value = true;
    message.value = "";
    try {
        await operation();
    } catch (problem) {
        message.value = (problem as Error).message;
    } finally {
        busy.value = false;
    }
}
onMounted(() =>
    run(async () => {
        const result = await api<{ quiet: Quiet | null }>("/alert-preferences");
        if (result.quiet) {
            quiet.value = result.quiet;
            enabled.value = true;
        }
    }),
);
function save() {
    void run(async () => {
        await api(
            "/alert-preferences",
            enabled.value
                ? { ...quiet.value, enabled: true }
                : { enabled: false },
        );
        message.value = "حُفظت إعدادات الإشعارات.";
    });
}
</script>
<template>
    <details class="card">
        <summary>ساعات هدوء الإشعارات</summary>
        <form @submit.prevent="save">
            <label
                ><input v-model="enabled" type="checkbox" /> أجّل الإشعارات خلال
                ساعات الهدوء</label
            >
            <template v-if="enabled">
                <label
                    >بداية الهدوء<input
                        v-model="quiet.quiet_start"
                        type="time"
                        required
                /></label>
                <label
                    >نهاية الهدوء<input
                        v-model="quiet.quiet_end"
                        type="time"
                        required
                /></label>
                <label
                    >المنطقة الزمنية<input
                        v-model.trim="quiet.timezone"
                        dir="ltr"
                        required
                /></label>
            </template>
            <button type="submit" :disabled="busy">حفظ الإعدادات</button>
            <p v-if="message" role="status">{{ message }}</p>
        </form>
    </details>
</template>
