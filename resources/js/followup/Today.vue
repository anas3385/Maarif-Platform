<script setup lang="ts">
import { onMounted, ref } from "vue";
import { api } from "../rooms";
import { followupLink, type Dashboard } from "./types";

const result = ref<Dashboard>();
const error = ref("");
async function load() {
    error.value = "";
    try {
        result.value = await api<Dashboard>("/today");
    } catch (problem) {
        error.value = (problem as Error).message;
    }
}
onMounted(load);
</script>
<template>
    <section class="gridCards" aria-label="متابعة التعلم">
        <article class="card" v-if="error" role="alert">
            <p>{{ error }}</p>
            <button @click="load">أعد تحميل المتابعة</button>
        </article>
        <p v-else-if="!result" role="status">جارٍ تحميل المتابعة…</p>
        <template v-else-if="result.rooms.length">
            <article class="card">
                <h2>عبء الأسبوع</h2>
                <p>
                    {{ result.weekly_minutes }} دقيقة بمهام مؤرخة من
                    {{ result.weekly_available }} دقيقة متاحة.
                </p>
                <p v-if="result.weekly_done">
                    أنجزت هذا الأسبوع {{ result.weekly_done }} من الدروس. سيبقى
                    إنجازك محفوظًا.
                </p>
                <p v-if="result.overdue_minutes">
                    {{ result.overdue_minutes }} دقيقة متأخرة.
                    <template
                        v-if="result.recovery_budget >= result.overdue_minutes"
                        >يمكن تخصيص جزء من وقت الأسبوع المتبقي
                        لتعويضها.</template
                    >
                    <template v-else
                        >الوقت المتبقي لا يكفي لكل المتأخرات. اطلب تمديدًا من
                        صفحة المتابعة.</template
                    >
                </p>
                <ol v-if="result.recovery.length">
                    <li v-for="task in result.recovery" :key="task.id">
                        <a :href="followupLink(task.room_id)"
                            >{{ task.title }} · {{ task.minutes }} دقيقة</a
                        >
                        <small v-for="slot in task.slots" :key="slot.date">
                            · {{ slot.date }} ({{ slot.minutes }} د)</small
                        >
                    </li>
                </ol>
            </article>
            <article v-for="room in result.rooms" :key="room.id" class="card">
                <h2>{{ room.title }}</h2>
                <p>
                    أُنجز {{ room.completed }} من {{ room.published }} دروس
                    منشورة · الخطة {{ room.planned || "غير محددة" }}
                </p>
                <p v-if="room.pending">{{ room.pending }} بانتظار التصحيح</p>
                <p v-if="!room.active">المتابعة متوقفة لهذه الغرفة حاليًا.</p>
                <template v-else>
                    <p v-if="room.next">
                        المهمة التالية · {{ room.next.title }} ({{
                            room.next.minutes
                        }}
                        دقيقة)
                    </p>
                    <p>
                        {{
                            room.past_due
                                ? room.on_time +
                                  " من " +
                                  room.past_due +
                                  " أُنجزت في الموعد"
                                : "لا توجد مواعيد مستحقة بعد"
                        }}
                    </p>
                    <p v-if="room.reviews.length">
                        مراجعات مستحقة · {{ room.reviews.length }}
                    </p>
                    <p v-if="room.published">
                        تقدير إتمام المنشور ·
                        {{
                            room.estimated_weeks === null
                                ? "بيانات غير كافية"
                                : room.estimated_weeks + " أسبوع"
                        }}
                    </p>
                </template>
                <a class="outlineBtn" :href="followupLink(room.id)"
                    >متابعة الغرفة</a
                >
            </article>
        </template>
    </section>
</template>
