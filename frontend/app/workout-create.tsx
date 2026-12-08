import { router, useLocalSearchParams } from "expo-router";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";

import { useI18n } from "@/src/i18n";
import { api } from "@/src/api";
import { makeStyles, spacing } from "@/src/theme";
import { Btn, Card, Chip, Field, Header, toast, useText, Wrap } from "@/src/ui";
import { workoutExercises, workoutText, WorkoutGroup, WorkoutLevel } from "@/src/workout-data";

type Mode = "menu" | "manual" | "exercise";

export default function WorkoutCreate() {
  const params = useLocalSearchParams<{ mode?: Mode }>();
  const { lang, t } = useI18n();
  const copy = workoutText(lang);
  const s = useS();
  const tx = useText();
  const [mode, setMode] = useState<Mode>(params.mode ?? "menu");
  const [level, setLevel] = useState<WorkoutLevel>("beginner");
  const [group, setGroup] = useState<WorkoutGroup>("full");
  const [days, setDays] = useState(2);
  const [name, setName] = useState("");
  const [selected, setSelected] = useState<string[]>(["squat", "incline-pushup", "glute-bridge"]);
  const [setType, setSetType] = useState<"straight" | "superset" | "drop">("straight");
  const [restSeconds, setRestSeconds] = useState("90");
  const [weightKg, setWeightKg] = useState("0");
  const [exerciseName, setExerciseName] = useState("");
  const [exercisePhoto, setExercisePhoto] = useState<{ uri: string; base64: string } | null>(null);
  const [equipment, setEquipment] = useState("");
  const [description, setDescription] = useState("");
  const [customExercises, setCustomExercises] = useState<any[]>([]);
  const text = useMemo(() => ({
    create: lang === "ru" ? "Создание тренировок" : lang === "az" ? "Məşq yarat" : "Create workout",
    manual: lang === "ru" ? "Создать программу вручную" : lang === "az" ? "Proqramı əl ilə yarat" : "Create a program manually",
    custom: lang === "ru" ? "Добавить своё упражнение" : lang === "az" ? "Öz məşqini əlavə et" : "Add your own exercise",
    level: lang === "ru" ? "Уровень" : lang === "az" ? "Səviyyə" : "Level",
    days: lang === "ru" ? "Тренировок в неделю" : lang === "az" ? "Həftəlik məşq sayı" : "Sessions per week",
    pick: lang === "ru" ? "Упражнения и подходы" : lang === "az" ? "Məşqlər və setlər" : "Exercises and sets",
    save: lang === "ru" ? "Сохранить программу" : lang === "az" ? "Proqramı yadda saxla" : "Save program",
    saveExercise: lang === "ru" ? "Сохранить упражнение" : lang === "az" ? "Məşqi yadda saxla" : "Save exercise",
    newProgram: lang === "ru" ? "Название программы" : lang === "az" ? "Proqramın adı" : "Program name",
    exercise: lang === "ru" ? "Название упражнения" : lang === "az" ? "Məşqin adı" : "Exercise name",
    equipment: lang === "ru" ? "Инвентарь" : lang === "az" ? "Ləvazimat" : "Equipment",
    description: lang === "ru" ? "Техника выполнения" : lang === "az" ? "İcra qaydası" : "Instructions",
    saved: lang === "ru" ? "Программа сохранена" : lang === "az" ? "Proqram yadda saxlanıldı" : "Program saved",
    added: lang === "ru" ? "Упражнение добавлено" : lang === "az" ? "Məşq əlavə edildi" : "Exercise added",
    muscles: lang === "ru" ? "Группа мышц" : lang === "az" ? "Əzələ qrupu" : "Muscle group",
  }), [lang]);
  const levels: WorkoutLevel[] = ["beginner", "intermediate", "advanced"];
  const groups: WorkoutGroup[] = ["full", "chest", "back", "shoulders", "arms", "legs", "core"];
  const levelLabel = (value: WorkoutLevel) => copy[value];
  const groupLabel = (value: WorkoutGroup) => copy[value];
  useEffect(() => { if (params.mode) setMode(params.mode); }, [params.mode]);
  useEffect(() => { if (mode === "exercise" && group === "full") setGroup("chest"); }, [mode, group]);
  useEffect(() => { api<any[]>("/workouts/exercises").then(setCustomExercises).catch(() => {}); }, []);

  const saveManual = async () => {
    const movements = [
      ...workoutExercises.map((item) => ({ id: item.id, name: item.name[lang], group: item.group, sets: item.sets, reps: item.reps, equipment: item.equipment[lang], set_type: setType, rest_seconds: +restSeconds || 0, weight_kg: +weightKg || 0 })),
      ...customExercises.map((item) => ({ id: item.id, exercise_id: item.id, has_photo: !!item.has_photo, name: item.name, group: item.group, sets: 3, reps: "8–12", equipment: item.equipment || "", description: item.description || "", set_type: setType, rest_seconds: +restSeconds || 0, weight_kg: +weightKg || 0 })),
    ].filter((item) => selected.includes(item.id));
    if (!name.trim() || !movements.length) return toast(t.error);
    try {
      await api("/workouts/programs", { body: { name: name.trim(), level, group, days, exercises: movements } });
      toast(text.saved); router.back();
    } catch { toast(t.error); }
  };
  const saveExercise = async () => {
    if (!exerciseName.trim()) return toast(t.error);
    try {
      await api("/workouts/exercises", { body: { name: exerciseName.trim(), group, equipment: equipment.trim(), description: description.trim(), photo_data: exercisePhoto?.base64 } });
      toast(text.added); router.back();
    } catch { toast(t.error); }
  };
  const pickExercisePhoto = async (camera: boolean) => {
    if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return toast(t.camera_need);
    const result = camera
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.75 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.75 });
    if (result.canceled) return;
    const photo = await ImageManipulator.manipulateAsync(result.assets[0].uri, [{ resize: { width: 960 } }], { compress: 0.58, format: ImageManipulator.SaveFormat.JPEG, base64: true });
    if (photo.base64) setExercisePhoto({ uri: photo.uri, base64: photo.base64 });
  };

  return <View style={s.root}>
    <Header title={mode === "menu" ? text.create : mode === "manual" ? text.manual : text.custom} onBack={() => mode === "menu" ? router.back() : setMode("menu")} />
    <ScrollView contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl }}>
      {mode === "menu" ? <>
        <Card style={s.option}><Text style={tx.h2}>{text.manual}</Text><Text style={tx.body}>{lang === "ru" ? "Выберите упражнения, задайте уровень и сохраните свою программу." : lang === "az" ? "Məşqləri seçin, səviyyəni təyin edin və öz proqramınızı yadda saxlayın." : "Choose exercises, set the level and save your own program."}</Text><Btn testID="create-manual-program" title={text.manual} variant="secondary" onPress={() => setMode("manual")} /></Card>
        <Card style={s.option}><Text style={tx.h2}>{text.custom}</Text><Text style={tx.body}>{lang === "ru" ? "Добавьте упражнение с группой мышц и подсказкой по технике." : lang === "az" ? "Əzələ qrupu və icra qaydası ilə yeni məşq əlavə edin." : "Add an exercise with a muscle group and technique notes."}</Text><Btn testID="create-custom-exercise" title={text.custom} variant="ghost" onPress={() => setMode("exercise")} /></Card>
      </> : null}

      {mode === "manual" ? <Card style={s.option}>
        <Field testID="manual-program-name" label={text.newProgram} value={name} onChangeText={setName} />
        <Text style={tx.h3}>{text.level}</Text><Wrap>{levels.map((item) => <Chip key={item} testID={`manual-level-${item}`} label={levelLabel(item)} active={level === item} onPress={() => setLevel(item)} />)}</Wrap>
        <Text style={tx.h3}>{text.days}</Text><Wrap>{[2, 3, 4, 5].map((item) => <Chip key={item} testID={`manual-days-${item}`} label={`${item}`} active={days === item} onPress={() => setDays(item)} />)}</Wrap>
        <Text style={tx.h3}>{text.pick}</Text>
        <Text style={tx.h3}>{lang === "ru" ? "Тип подходов" : "Set style"}</Text><Wrap>{(["straight", "superset", "drop"] as const).map((item) => <Chip key={item} testID={`manual-set-type-${item}`} label={item === "straight" ? (lang === "ru" ? "Обычные" : "Straight") : item === "superset" ? "Superset" : "Drop set"} active={setType === item} onPress={() => setSetType(item)} />)}</Wrap>
        <View style={{ flexDirection: "row", gap: spacing.sm }}><View style={{ flex: 1 }}><Field testID="manual-rest" label={lang === "ru" ? "Отдых, сек" : "Rest, sec"} keyboardType="number-pad" value={restSeconds} onChangeText={setRestSeconds} /></View><View style={{ flex: 1 }}><Field testID="manual-weight" label={lang === "ru" ? "Вес, кг" : "Weight, kg"} keyboardType="decimal-pad" value={weightKg} onChangeText={setWeightKg} /></View></View>
        {workoutExercises.map((item) => <Chip key={item.id} testID={`manual-exercise-${item.id}`} label={`${selected.includes(item.id) ? "✓ " : ""}${item.name[lang]} · ${item.sets}×${item.reps}`} active={selected.includes(item.id)} onPress={() => setSelected((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id])} />)}
        {customExercises.map((item) => <Chip key={item.id} testID={`manual-exercise-${item.id}`} label={`${selected.includes(item.id) ? "✓ " : ""}${item.name} · ${groupLabel(item.group)}`} active={selected.includes(item.id)} onPress={() => setSelected((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id])} />)}
        <Btn testID="manual-program-save" title={text.save} onPress={saveManual} />
      </Card> : null}

      {mode === "exercise" ? <Card style={s.option}>
        {exercisePhoto ? <Image source={{ uri: exercisePhoto.uri }} style={{ width: "100%", height: 190, borderRadius: 16 }} contentFit="cover" /> : null}
        <View style={{ flexDirection: "row", gap: spacing.sm }}><Btn testID="exercise-photo-camera" title={t.take_photo} icon="camera" variant="secondary" onPress={() => pickExercisePhoto(true)} /><Btn testID="exercise-photo-gallery" title={t.from_gallery} icon="images" variant="ghost" onPress={() => pickExercisePhoto(false)} /></View>
        <Field testID="custom-exercise-name" label={text.exercise} value={exerciseName} onChangeText={setExerciseName} />
        <Text style={tx.h3}>{text.muscles}</Text><Wrap>{groups.filter((item) => item !== "full").map((item) => <Chip key={item} testID={`custom-exercise-group-${item}`} label={groupLabel(item)} active={group === item} onPress={() => setGroup(item)} />)}</Wrap>
        <Field testID="custom-exercise-equipment" label={text.equipment} value={equipment} onChangeText={setEquipment} />
        <Field testID="custom-exercise-description" label={text.description} multiline value={description} onChangeText={setDescription} />
        <Btn testID="custom-exercise-save" title={text.saveExercise} onPress={saveExercise} />
      </Card> : null}
    </ScrollView>
  </View>;
}

const useS = makeStyles((c) => ({ root: { flex: 1, backgroundColor: c.surface }, option: { gap: spacing.md } }));
