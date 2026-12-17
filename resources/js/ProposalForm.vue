<script setup lang="ts">
import { ref, watch, onBeforeUnmount } from "vue";
import { api, fields, steps, type Data, type Proposal } from "./rooms";
import PlanSummary from "./PlanSummary.vue";
const props = defineProps<{ proposal: Proposal }>();
const emit = defineEmits<{ done: [] }>();
const d = ref<Data>({ access: "members", ...props.proposal.data });
const step = ref(0),
    saved = ref(""),
    error = ref(""),
    confirmed = ref(false),
    busy = ref(false);
const optional = [
    "prerequisites",
    "late",
    "absence",
    "retry",
    "visibility",
    "access",
    "delivery",
    "communication",
    "assessment",
    "audience",
];
const numbers = ["capacity", "expected", "lessons", "frequency", "hours"];
let revision = props.proposal.revision,
    timer: number,
    chain = Promise.resolve();
function save(submit = false) {
    clearTimeout(timer);
    const data = { ...d.value };
    if (data.schedule === "open") {
        delete data.start;
        delete data.end;
    }
    chain = chain.then(async () => {
        saved.value = "جارٍ الحفظ…";
        error.value = "";
        try {
            const p = await api<Proposal>("/proposals/" + props.proposal.id, {
                data,
                revision,
                submit,
                confirmed: confirmed.value,
            });
            revision = p.revision;
            saved.value = "حُفظت المسودة";
            if (submit) emit("done");
        } catch (e) {
            saved.value = "لم يُحفظ";
            error.value = (e as Error).message;
        }
    });
    return chain;
}
watch(
    d,
    () => {
        saved.value = "تعديلات جديدة";
        clearTimeout(timer);
        timer = window.setTimeout(() => save(), 550);
    },
    { deep: true },
);
onBeforeUnmount(() => {
    if (saved.value === "تعديلات جديدة") void save();
    clearTimeout(timer);
});
async function advance() {
    if (busy.value) return;
    busy.value = true;
    await save(step.value === 3);
    if (!error.value && step.value < 3) {
        step.value++;
        window.scrollTo(0, 0);
    }
    busy.value = false;
}
async function leave() {
    busy.value = true;
    await save();
    busy.value = false;
    if (!error.value) emit("done");
}
</script>
<template>
    <form class="card editor" @submit.prevent="advance">
        <div class="bar">
            <small>الخطوة {{ step + 1 }} من 4</small
            ><span aria-live="polite">{{ saved }}</span>
        </div>
        <progress :value="step + 1" max="4" />
        <h2>
            {{
                ["عن الغرفة", "الخطة التعليمية", "ضوابط الغرفة", "راجع طلبك"][
                    step
                ]
            }}
        </h2>
        <div v-if="step < 3" :key="step" class="formGrid">
            <template v-for="k in steps[step]" :key="k">
                <label
                    v-if="
                        !['start', 'end'].includes(k) || d.schedule === 'timed'
                    "
                    >{{ fields[k] }}
                    <span v-if="optional.includes(k)">اختياري</span>
                    <select v-if="k === 'schedule'" v-model="d[k]">
                        <option value="open">مفتوحة</option>
                        <option value="timed">زمنية</option>
                    </select>
                    <select v-else-if="k === 'access'" v-model="d[k]">
                        <option value="members">قراءة للأعضاء</option>
                        <option value="staff">المشرف والإدارة فقط</option>
                    </select>
                    <textarea
                        v-else-if="
                            [
                                'sources',
                                'summary',
                                'goal',
                                'conditions',
                            ].includes(k)
                        "
                        v-model="d[k]"
                        required
                        maxlength="1500"
                        rows="2"
                    />
                    <input
                        v-else
                        v-model="d[k]"
                        :name="k"
                        :readonly="!!proposal.room_id && k === 'subject'"
                        :required="!optional.includes(k)"
                        :type="
                            numbers.includes(k)
                                ? 'number'
                                : ['start', 'end'].includes(k)
                                  ? 'date'
                                  : 'text'
                        "
                        :min="k === 'end' ? d.start : 1"
                        :max="k === 'hours' ? 168 : 10000"
                        :maxlength="
                            ['name', 'subject', 'category', 'level'].includes(k)
                                ? 90
                                : 1500
                        "
                    /> </label
            ></template>
        </div>
        <template v-else
            ><PlanSummary :data="d" /><label
                ><input v-model="confirmed" required type="checkbox" /> أؤكد صحة
                البيانات</label
            ></template
        >
        <p v-if="error" role="alert">{{ error }}</p>
        <div class="row">
            <button
                v-if="step"
                type="button"
                @click="
                    step--;
                    confirmed = false;
                "
            >
                السابق</button
            ><button type="button" :disabled="busy" @click="leave">
                حفظ وخروج</button
            ><button class="primary" :disabled="busy">
                {{ step === 3 ? "إرسال الطلب" : "التالي" }}
            </button>
        </div>
    </form>
</template>
