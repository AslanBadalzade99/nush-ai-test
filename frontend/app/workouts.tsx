import { useQuery } from "@tanstack/react-query";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Image, Pressable, ScrollView, Text, View, type ImageStyle } from "react-native";

import { useI18n } from "@/src/i18n";
import { api } from "@/src/api";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { Card, Chip, Header, Ionicons, useText } from "@/src/ui";
import { workoutExercises, workoutText, WorkoutLevel, WorkoutGroup } from "@/src/workout-data";
import { readWorkoutList, removeWorkoutItem } from "@/src/workout-storage";

const plans = [
  { id: "starter", title: "fullStarter", level: "beginner" as WorkoutLevel, sessions: 2, minutes: 30, exerciseIds: ["squat", "incline-pushup", "glute-bridge", "bird-dog"] },
  { id: "balanced", title: "balanced", level: "intermediate" as WorkoutLevel, sessions: 3, minutes: 39, exerciseIds: ["goblet-squat", "row", "shoulder-press", "plank"] },
  { id: "strength", title: "strength", level: "advanced" as WorkoutLevel, sessions: 4, minutes: 45, exerciseIds: ["goblet-squat", "row", "shoulder-press", "bicep-curl"] },
  { id: "volume", title: "strength", level: "enthusiast" as WorkoutLevel, sessions: 4, minutes: 50, exerciseIds: ["goblet-squat", "row", "shoulder-press", "plank"] },
  { id: "expert", title: "strength", level: "expert" as WorkoutLevel, sessions: 5, minutes: 55, exerciseIds: ["goblet-squat", "row", "shoulder-press", "bicep-curl"] },
];
const groups: WorkoutGroup[] = ["full", "chest", "back", "shoulders", "arms", "legs", "core"];
const levels: WorkoutLevel[] = ["beginner", "intermediate", "advanced", "enthusiast", "expert"];
const photoUrl = (entry: any) => entry?.images?.find((image: any) => String(image.style) === "4")?.thumbnails?.medium
  ?? entry?.images?.[0]?.thumbnails?.medium ?? entry?.images?.[0]?.image ?? null;

function ExercisePhoto({ item, fallback }: { item: any; fallback?: string | null }) {
  const { colors } = useTheme();
  const s = useS();
  const photo = useQuery({ queryKey: ["workout-exercise-photo", item.id], enabled: !!item.has_photo && !!item.id, queryFn: () => api<{ data_uri: string }>(`/workouts/exercises/${item.id}/photo`) });
  const uri = photo.data?.data_uri || fallback;
  return uri ? <Image source={{ uri }} style={s.exercisePhoto as ImageStyle} resizeMode="cover" accessibilityLabel={item.name} />
    : <View style={s.exercisePhotoFallback}><Ionicons name="barbell-outline" size={28} color={colors.brandPrimary} /></View>;
}

export default function Workouts() {
  const { lang } = useI18n();
  const copy = workoutText(lang);
  const s = useS();
  const tx = useText();
  const { colors } = useTheme();
  const [level, setLevel] = useState<WorkoutLevel>("beginner");
  const [group, setGroup] = useState<WorkoutGroup>("full");
  const [program, setProgram] = useState<string | null>(null);
  const [savedPlans, setSavedPlans] = useState<any[]>([]);
  const [customExercises, setCustomExercises] = useState<any[]>([]);
  const photos = useQuery({
    queryKey: ["wger-exercise-images"],
    staleTime: 24 * 60 * 60 * 1000,
    retry: 1,
    queryFn: async () => {
      const response = await fetch("https://wger.de/api/v2/exerciseinfo/?limit=1000&language=2");
      if (!response.ok) throw new Error("Exercise library unavailable");
      return response.json() as Promise<{ results: any[] }>;
    },
  });
  const imageFor = (search: string, group?: WorkoutGroup) => {
    const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
    const needle = normalize(search);
    const candidates = (photos.data?.results ?? []).filter((item) => photoUrl(item));
    const found = candidates.find((item) => normalize(String(item.name)) === needle)
      ?? candidates.find((item) => normalize(String(item.name)).includes(needle) || needle.includes(normalize(String(item.name))))
      ?? candidates.find((item) => group && normalize(String(item.category?.name ?? "")).includes(group === "arms" ? "arm" : group));
    return photoUrl(found);
  };
  const visiblePlans = plans.filter((item) => item.level === level);
  const visibleExercises = workoutExercises.filter((item) => group === "full" || item.group === group);
  const groupNames: Record<WorkoutGroup, string> = { full: copy.full, chest: copy.chest, back: copy.back, shoulders: copy.shoulders, arms: copy.arms, legs: copy.legs, core: copy.core };
  const levelNames: Record<WorkoutLevel, string> = { beginner: copy.beginner, intermediate: copy.intermediate, advanced: copy.advanced, enthusiast: copy.enthusiast, expert: copy.expert };
  const chosen = plans.find((item) => item.id === program) ?? savedPlans.find((item) => item.id === program);
  const deleteCopy = lang === "ru" ? { title: "Удалить?", message: "Эту запись нельзя будет восстановить.", cancel: "Отмена", remove: "Удалить" }
    : lang === "az" ? { title: "Silinsin?", message: "Bu qeydi geri qaytarmaq mümkün olmayacaq.", cancel: "Ləğv et", remove: "Sil" }
      : { title: "Delete this?", message: "This cannot be undone.", cancel: "Cancel", remove: "Delete" };
  const deleteFailed = lang === "ru" ? "Не удалось удалить. Проверьте подключение и попробуйте снова." : lang === "az" ? "Silinmədi. İnterneti yoxlayıb yenidən cəhd edin." : "Could not delete. Check your connection and try again.";

  useFocusEffect(useCallback(() => {
    let active = true;
    Promise.all([readWorkoutList<any>("workout_programs"), api<any[]>("/workouts/programs").catch(() => [])]).then(([local, remote]) => {
      if (active) setSavedPlans([...local, ...remote]);
    });
    Promise.all([readWorkoutList<any>("workout_custom_exercises"), api<any[]>("/workouts/exercises").catch(() => [])]).then(([local, remote]) => {
      if (active) setCustomExercises([...local, ...remote]);
    });
    return () => { active = false; };
  }, []));

  const exerciseCard = (exercise: typeof workoutExercises[number]) => {
    const image = imageFor(exercise.search, exercise.group);
    return <Card key={exercise.id} testID={`exercise-${exercise.id}`} style={s.exerciseCard}>
      <ExercisePhoto item={{ id: exercise.id, name: exercise.name[lang] }} fallback={image} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={tx.h3}>{exercise.name[lang]}</Text>
        <Text style={tx.muted}>{exercise.sets} {copy.sets} × {exercise.reps} {copy.reps}</Text>
        <Text style={tx.muted}>{copy.equipment}: {exercise.equipment[lang]}</Text>
      </View>
    </Card>;
  };
  const deleteSaved = (kind: "program" | "exercise", item: any) => Alert.alert(deleteCopy.title, deleteCopy.message, [
    { text: deleteCopy.cancel, style: "cancel" },
    { text: deleteCopy.remove, style: "destructive", onPress: async () => {
      const localKey = kind === "program" ? "workout_programs" : "workout_custom_exercises";
      try {
        if (item.user_id) await api(`/workouts/${kind === "program" ? `programs/${item.id}` : `exercises/${item.id}`}`, { method: "DELETE" });
        else if (!await removeWorkoutItem<any>(localKey, item.id)) throw new Error("Local delete failed");
      } catch { return Alert.alert(deleteCopy.title, deleteFailed); }
      if (kind === "program") setSavedPlans((items) => items.filter((entry) => entry.id !== item.id));
      else setCustomExercises((items) => items.filter((entry) => entry.id !== item.id));
      if (program === item.id) setProgram(null);
    } },
  ]);

  return <View style={s.root}>
    <Header title={copy.title} onBack={() => router.back()} />
    <ScrollView contentContainerStyle={{ paddingBottom: spacing.xl }}>
      <Text style={s.heading}>{copy.level}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>
        {levels.map((item) => <Chip key={item} testID={`workout-level-${item}`} label={levelNames[item]} active={level === item} onPress={() => { setLevel(item); setProgram(null); }} />)}
      </ScrollView>
      <Text style={s.heading}>{copy.muscle}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>
        {groups.map((item) => <Chip key={item} testID={`workout-muscle-${item}`} label={groupNames[item]} active={group === item} onPress={() => setGroup(item)} />)}
      </ScrollView>
      <Text style={s.heading}>{copy.programs}</Text>
      {visiblePlans.map((item) => {
        const firstExercise = workoutExercises.find((exercise) => exercise.id === item.exerciseIds[0]);
        const image = firstExercise ? imageFor(firstExercise.search, firstExercise.group) : null;
        return <Pressable key={item.id} testID={`workout-program-${item.id}`} onPress={() => setProgram(program === item.id ? null : item.id)}>
          <Card style={s.program}>
            {image ? <Image source={{ uri: image }} style={s.programPhoto as ImageStyle} resizeMode="cover" accessibilityLabel={copy[item.title as keyof typeof copy]} /> : <View style={s.programPhotoFallback}><Ionicons name="barbell-outline" size={32} color={colors.brandPrimary} /></View>}
            <View style={{ flex: 1, gap: 4 }}><Text style={tx.h3}>{copy[item.title as keyof typeof copy]}</Text><Text style={tx.muted}>{item.sessions} {copy.sessions} · {levelNames[item.level]}</Text><Text style={tx.muted}>{item.minutes} {copy.minutes}</Text></View>
            <Ionicons name={program === item.id ? "chevron-up" : "chevron-forward"} size={22} color={colors.muted} />
          </Card>
        </Pressable>;
      })}
      {savedPlans.map((item) => <Card key={item.id} testID={`saved-workout-${item.id}`} style={s.program}>
        <Pressable style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.md }} onPress={() => setProgram(program === item.id ? null : item.id)}>
          <View style={s.programPhotoFallback}><Ionicons name="barbell-outline" size={28} color={colors.brandPrimary} /></View><View style={{ flex: 1, gap: 4 }}><Text style={tx.h3}>{item.name}</Text><Text style={tx.muted}>{item.days} {copy.sessions} · {levelNames[item.level as WorkoutLevel] ?? item.level}</Text></View><Ionicons name={program === item.id ? "chevron-up" : "chevron-forward"} size={22} color={colors.muted} />
        </Pressable>
        <Pressable testID={`delete-workout-${item.id}`} accessibilityRole="button" accessibilityLabel={deleteCopy.remove} hitSlop={10} onPress={() => deleteSaved("program", item)}><Ionicons name="trash-outline" size={21} color={colors.error} /></Pressable>
      </Card>)}
      {chosen ? <Card testID="workout-program-details" style={{ marginHorizontal: spacing.md, gap: spacing.sm }}>
        <Text style={tx.h3}>{copy.details}</Text>
        {(chosen.exercises ?? []).map((exercise: any, index: number) => <Card key={`${exercise.name}-${index}`} style={s.exerciseCard}><ExercisePhoto item={{ ...exercise, id: exercise.exercise_id, has_photo: exercise.has_photo }} fallback={imageFor(exercise.name, exercise.group)} /><View style={{ flex: 1, gap: 3 }}><Text style={tx.h3}>{exercise.name}</Text><Text style={tx.muted}>{exercise.group ? groupNames[exercise.group as WorkoutGroup] ?? exercise.group : ""} · {exercise.sets} {copy.sets} × {exercise.reps}</Text>{exercise.equipment ? <Text style={tx.muted}>{copy.equipment}: {exercise.equipment}</Text> : null}{exercise.description ? <Text style={tx.muted}>{exercise.description}</Text> : null}</View></Card>)}
        {(chosen.exerciseIds ?? []).map((id: string) => { const exercise = workoutExercises.find((entry) => entry.id === id); return exercise ? exerciseCard(exercise) : null; })}
        <Text style={tx.muted}>{copy.source} · {chosen.sessions ?? chosen.days} {copy.sessions}</Text>
      </Card> : null}
      {customExercises.length ? <>
        <Text style={s.heading}>{copy.exercises} · {lang === "ru" ? "Мои упражнения" : lang === "az" ? "Məşqlərim" : "My exercises"}</Text>
        <View style={{ gap: spacing.sm, paddingHorizontal: spacing.md }}>{customExercises.map((item) => { const image = imageFor(item.name, item.group); return <Card key={item.id} testID={`custom-exercise-${item.id}`} style={s.exerciseCard}><ExercisePhoto item={item} fallback={image} /><View style={{ flex: 1 }}><Text style={tx.h3}>{item.name}</Text><Text style={tx.muted}>{groupNames[item.group as WorkoutGroup] ?? item.group}{item.equipment ? ` · ${item.equipment}` : ""}</Text>{item.description ? <Text style={tx.muted}>{item.description}</Text> : null}</View><Pressable testID={`delete-exercise-${item.id}`} accessibilityRole="button" accessibilityLabel={deleteCopy.remove} hitSlop={10} onPress={() => deleteSaved("exercise", item)}><Ionicons name="trash-outline" size={21} color={colors.error} /></Pressable></Card>; })}</View>
      </> : null}
      <Text style={s.heading}>{copy.exercises} · {groupNames[group]}</Text>
      <View style={{ gap: spacing.sm, paddingHorizontal: spacing.md }}>{visibleExercises.map(exerciseCard)}</View>
      <Text style={[tx.muted, { marginHorizontal: spacing.md, marginTop: spacing.md }]}>{copy.credit}</Text>
      <View style={s.actions}>
        <Chip testID="workout-manual" label={copy.manual} onPress={() => router.push({ pathname: "/workout-create", params: { mode: "manual" } })} />
        <Chip testID="workout-custom-exercise" label={copy.custom} onPress={() => router.push({ pathname: "/workout-create", params: { mode: "exercise" } })} />
      </View>
    </ScrollView>
  </View>;
}

const useS = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  heading: { color: c.onSurface, fontSize: 20, fontWeight: "800", marginHorizontal: spacing.md, marginTop: spacing.md, marginBottom: spacing.xs },
  filters: { gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  program: { marginHorizontal: spacing.md, marginVertical: spacing.xs, flexDirection: "row", alignItems: "center", gap: spacing.md },
  programPhoto: { width: 76, height: 76, borderRadius: radius.md, backgroundColor: c.surfaceTertiary },
  programPhotoFallback: { width: 76, height: 76, borderRadius: radius.md, backgroundColor: c.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  exerciseCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.sm },
  exercisePhoto: { width: 78, height: 72, borderRadius: radius.md, backgroundColor: c.surfaceTertiary },
  exercisePhotoFallback: { width: 78, height: 72, borderRadius: radius.md, backgroundColor: c.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  actions: { padding: spacing.md, gap: spacing.sm },
}));
