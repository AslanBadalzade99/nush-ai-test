import { Lang } from "./i18n";

export const workoutCopy = {
  az: {
    title: "Məşq kitabxanası", level: "Səviyyə", beginner: "Başlanğıc", intermediate: "Orta", advanced: "İrəli", enthusiast: "Həvəskar", expert: "Ekspert",
    programs: "Proqramlar", muscle: "Əzələ qrupu", full: "Bütün bədən", chest: "Sinə", back: "Kürək", shoulders: "Çiyinlər", arms: "Qollar", legs: "Ayaqlar", core: "Korpus",
    choose: "Hamısı", sessions: "məşq / həftə", minutes: "dəq", exercises: "Məşqlər", sets: "set", reps: "təkrar", equipment: "Ləvazimat", bodyweight: "Bədən çəkisi", view: "Proqrama bax",
    manual: "Əl ilə proqram yarat", custom: "Öz məşqini əlavə et", credit: "Məşq şəkillərinin mənbəyi: wger. Lisenziya hər material üçün fərqlənə bilər.", no_photo: "Şəkil yoxdur",
    fullStarter: "Bütün bədən — başlanğıc", balanced: "Bütün bədən — balanslı", strength: "Güc məşqi", details: "Proqramın tərkibi", source: "Məşq proqramı", 
  },
  ru: {
    title: "Библиотека тренировок", level: "Уровень", beginner: "Начальный", intermediate: "Средний", advanced: "Продвинутый", enthusiast: "Любитель", expert: "Эксперт",
    programs: "Программы", muscle: "Группа мышц", full: "Всё тело", chest: "Грудь", back: "Спина", shoulders: "Плечи", arms: "Руки", legs: "Ноги", core: "Кор",
    choose: "Все", sessions: "трен./нед.", minutes: "мин", exercises: "Упражнения", sets: "подхода", reps: "повторений", equipment: "Инвентарь", bodyweight: "Свой вес", view: "Смотреть программу",
    manual: "Создать программу вручную", custom: "Добавить своё упражнение", credit: "Источник фото упражнений — wger; лицензия может отличаться у каждого материала.", no_photo: "Нет фото",
    fullStarter: "Всё тело — начальный", balanced: "Всё тело — баланс", strength: "Силовая программа", details: "Состав программы", source: "План тренировок",
  },
  en: {
    title: "Workout library", level: "Level", beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced", enthusiast: "Enthusiast", expert: "Expert",
    programs: "Programs", muscle: "Muscle group", full: "Full body", chest: "Chest", back: "Back", shoulders: "Shoulders", arms: "Arms", legs: "Legs", core: "Core",
    choose: "All", sessions: "sessions/week", minutes: "min", exercises: "Exercises", sets: "sets", reps: "reps", equipment: "Equipment", bodyweight: "Bodyweight", view: "View program",
    manual: "Create a program manually", custom: "Add your own exercise", credit: "Exercise images are from wger; license terms may differ for each image.", no_photo: "No photo",
    fullStarter: "Full body starter", balanced: "Balanced full body", strength: "Strength plan", details: "Program details", source: "Workout plan",
  },
} as const;

export type WorkoutGroup = "full" | "chest" | "back" | "shoulders" | "arms" | "legs" | "core";
export type WorkoutLevel = "beginner" | "intermediate" | "advanced" | "enthusiast" | "expert";
export type WorkoutExercise = { id: string; name: Partial<Record<Lang, string>>; group: WorkoutGroup; level: WorkoutLevel; sets: number; reps: string; search: string; equipment: Partial<Record<Lang, string>> };

export const workoutExercises: WorkoutExercise[] = [
  { id: "squat", name: { az: "Oturub-qalxma", ru: "Приседания", en: "Bodyweight squat" }, group: "legs", level: "beginner", sets: 2, reps: "8–10", search: "squat", equipment: { az: "Bədən çəkisi", ru: "Свой вес", en: "Bodyweight" } },
  { id: "incline-pushup", name: { az: "Meyilli jim", ru: "Отжимания от опоры", en: "Incline push-up" }, group: "chest", level: "beginner", sets: 2, reps: "6–10", search: "incline push-up", equipment: { az: "Möhkəm dayaq", ru: "Устойчивая опора", en: "Stable bench" } },
  { id: "glute-bridge", name: { az: "Çanaq qaldırma", ru: "Ягодичный мост", en: "Glute bridge" }, group: "legs", level: "beginner", sets: 2, reps: "10–12", search: "glute bridge", equipment: { az: "Bədən çəkisi", ru: "Свой вес", en: "Bodyweight" } },
  { id: "bird-dog", name: { az: "Qol və ayaq uzatma", ru: "Подъём руки и ноги на четвереньках", en: "Bird dog" }, group: "core", level: "beginner", sets: 2, reps: "8 hər tərəf", search: "bird dog", equipment: { az: "Bədən çəkisi", ru: "Свой вес", en: "Bodyweight" } },
  { id: "row", name: { az: "Qantel ilə dartma", ru: "Тяга гантели в наклоне", en: "Dumbbell row" }, group: "back", level: "intermediate", sets: 3, reps: "8–12", search: "dumbbell row", equipment: { az: "Qantel", ru: "Гантель", en: "Dumbbell" } },
  { id: "goblet-squat", name: { az: "Qantellə oturub-qalxma", ru: "Приседания с гантелью", en: "Goblet squat" }, group: "legs", level: "intermediate", sets: 3, reps: "8–12", search: "goblet squat", equipment: { az: "Qantel", ru: "Гантель", en: "Dumbbell" } },
  { id: "plank", name: { az: "Planka", ru: "Планка", en: "Plank" }, group: "core", level: "beginner", sets: 2, reps: "20–30 san", search: "plank", equipment: { az: "Bədən çəkisi", ru: "Свой вес", en: "Bodyweight" } },
  { id: "shoulder-press", name: { az: "Çiyin pressi", ru: "Жим гантелей над головой", en: "Dumbbell shoulder press" }, group: "shoulders", level: "intermediate", sets: 3, reps: "8–12", search: "shoulder press", equipment: { az: "Qantel", ru: "Гантели", en: "Dumbbells" } },
  { id: "bicep-curl", name: { az: "Biseps bükmə", ru: "Сгибание рук на бицепс", en: "Biceps curl" }, group: "arms", level: "beginner", sets: 2, reps: "10–12", search: "biceps curl", equipment: { az: "Qantel", ru: "Гантели", en: "Dumbbells" } },
  { id: "wall-pushup", name: { az: "Divara jim", ru: "Отжимания от стены", en: "Wall push-up" }, group: "chest", level: "beginner", sets: 2, reps: "8–12", search: "wall push-up", equipment: { az: "Bədən çəkisi", ru: "Свой вес", en: "Bodyweight" } },
];

export const workoutText = (lang: Lang) => workoutCopy[lang as "az" | "ru" | "en"] || workoutCopy.en;
