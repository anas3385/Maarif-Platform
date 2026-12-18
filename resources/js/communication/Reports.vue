<script setup lang="ts">
import { onMounted, ref } from "vue";
import { api, date } from "../rooms";

type Report = {
    id: number;
    room: string;
    reporter: string;
    reason: string;
    snapshot: string;
    created_at: string;
};
const result = ref<{
    data: Report[];
    current_page: number;
    last_page: number;
}>();
const busy = ref(false);
const error = ref("");
async function load(page = 1) {
    if (busy.value) return;
    busy.value = true;
    error.value = "";
    try {
        result.value = await api("/communication-reports?page=" + page);
    } catch (problem) {
        error.value = (problem as Error).message;
    } finally {
        busy.value = false;
    }
}
onMounted(() => load());
</script>
<template>
    <section class="card">
        <h2>بلاغات الغرف</h2>
        <p v-if="busy" role="status">جارٍ التحميل…</p>
        <p v-if="error" role="alert">{{ error }}</p>
        <button v-if="error" @click="load(result?.current_page)">
            إعادة التحميل
        </button>
        <p v-if="result && !result.data.length">لا توجد بلاغات.</p>
        <article v-for="report in result?.data" :key="report.id" class="line">
            <h3>{{ report.room }} · {{ date(report.created_at) }}</h3>
            <p>المبلّغ · {{ report.reporter }}</p>
            <p>{{ report.reason }}</p>
            <blockquote>{{ report.snapshot }}</blockquote>
        </article>
        <div v-if="result && result.last_page > 1" class="row">
            <button
                :disabled="busy || result.current_page <= 1"
                @click="load(result.current_page - 1)"
            >
                السابق
            </button>
            <span>{{ result.current_page }} / {{ result.last_page }}</span>
            <button
                :disabled="busy || result.current_page >= result.last_page"
                @click="load(result.current_page + 1)"
            >
                التالي
            </button>
        </div>
    </section>
</template>
