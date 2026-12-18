<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class LessonInput extends FormRequest
{
    public function rules(): array
    {
        return [
            'unit_id' => 'required|integer',
            'title' => 'required|string|max:120',
            'minutes' => 'required|integer|min:1|max:360',
            'prerequisite_id' => 'nullable|integer',
            'revision' => 'nullable|integer|min:1',
            'goal' => 'required|string|max:500',
            'idea' => 'required|string|max:5000',
            'source' => 'required|string|max:2000',
            'example' => 'required|string|max:5000',
            'task' => 'nullable|string|max:3000',
            'completion' => 'required|in:reading,task,quiz,both',
            'questions' => 'present|array|list|max:20',
            'questions.*' => 'array:type,prompt,options,answer',
            'questions.*.type' => ['required', Rule::in(['choice', 'boolean', 'text'])],
            'questions.*.prompt' => 'required|string|max:400',
            'questions.*.options' => 'nullable|array|list|max:8',
            'questions.*.options.*' => 'required|string|max:150',
            'questions.*.answer' => 'nullable|integer|min:0|max:7',
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator) {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            $data = $validator->validated();
            if (in_array($data['completion'], ['task', 'both'], true) && empty($data['task'])) {
                $validator->errors()->add('task', 'أضف نص التطبيق قبل اختياره شرطًا للإتمام.');
            }
            if (in_array($data['completion'], ['quiz', 'both'], true) && empty($data['questions'])) {
                $validator->errors()->add('questions', 'أضف سؤالًا قبل اختيار الاختبار شرطًا للإتمام.');
            }

            foreach ($data['questions'] as $index => $question) {
                $count = count($question['options'] ?? []);
                if ($question['type'] === 'choice' && ($count < 2 || ! isset($question['answer']) || $question['answer'] >= $count)
                    || $question['type'] === 'boolean' && ! in_array((int) ($question['answer'] ?? -1), [0, 1], true)) {
                    $validator->errors()->add("questions.$index.answer", 'حدد إجابة صحيحة ضمن خيارات السؤال.');
                }
            }
        }];
    }
}
