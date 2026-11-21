import { CameraView, useCameraPermissions } from "expo-camera";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { ActivityIndicator, Linking, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";
import { Btn, Card, Field, Header, toast, useText } from "@/src/ui";
import { PortionPanel } from "./add-food";

export default function Barcode() {
  const { t } = useI18n();
  const { meal = "snack" } = useLocalSearchParams<{ meal: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const s = useS();
  const tx = useText();
  const [perm, request] = useCameraPermissions();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [food, setFood] = useState<any>(null);
  const [missing, setMissing] = useState<any>(null);
  const lock = useRef(false);

  const lookup = async (c: string) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setCode(c);
    try {
      const r = await api(`/barcode/${c}`);
      if (r.found) setFood(r.food);
      else setMissing({ name: "", brand: "", kcal: "", protein: "", carbs: "", fat: "" });
    } catch { toast(t.error); lock.current = false; } finally { setBusy(false); }
  };
  const submit = async () => {
    try {
      await api("/foods/submit", { body: { name_az: missing.name, brand: missing.brand, barcode: code, category: "packaged", kcal: +missing.kcal || 0, protein: +missing.protein || 0, carbs: +missing.carbs || 0, fat: +missing.fat || 0 } });
      toast(t.submitted); router.back();
    } catch { toast(t.error); }
  };

  return (
    <View style={s.root}>
      <Header title={t.barcode} onBack={() => router.back()} />
      <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: insets.bottom + spacing.lg }}>
        {!food && !missing && (
          <>
            {perm?.granted ? (
              <View style={s.cam}>
                <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e"] }}
                  onBarcodeScanned={({ data }) => lookup(data)} />
              </View>
            ) : (
              <Card testID="barcode-permission" style={{ gap: spacing.sm }}>
                <Text style={tx.body}>{t.camera_need}</Text>
                {perm && !perm.canAskAgain
                  ? <Btn testID="barcode-open-settings" title={t.open_settings} onPress={() => Linking.openSettings()} />
                  : <Btn testID="barcode-allow-camera" title={t.allow} onPress={request} />}
              </Card>
            )}
            <Field testID="barcode-manual-input" label="EAN / UPC" keyboardType="number-pad" value={code} onChangeText={setCode} />
            <Btn testID="barcode-lookup-button" title={t.add} loading={busy} disabled={code.length < 8} onPress={() => { lock.current = false; lookup(code); }} />
            {busy && <ActivityIndicator color={colors.brandPrimary} />}
          </>
        )}
        {food && <PortionPanel food={food} initialMeal={meal} onDone={() => router.back()} />}
        {missing && (
          <Card testID="barcode-not-found" style={{ gap: spacing.sm }}>
            <Text style={tx.h2}>{t.not_found}</Text>
            <Text style={tx.muted}>{code}</Text>
            <Field testID="submit-name" label={t.food_name} value={missing.name} onChangeText={(v) => setMissing({ ...missing, name: v })} />
            <Field testID="submit-brand" label="Brand" value={missing.brand} onChangeText={(v) => setMissing({ ...missing, brand: v })} />
            <Text style={tx.muted}>{t.per100}</Text>
            {(["kcal", "protein", "carbs", "fat"] as const).map((k) => (
              <Field key={k} testID={`submit-${k}`} label={k === "kcal" ? t.calories : t[k]} keyboardType="decimal-pad" value={missing[k]} onChangeText={(v) => setMissing({ ...missing, [k]: v })} />
            ))}
            <Btn testID="submit-product-button" title={t.submit_product} disabled={!missing.name} onPress={submit} />
          </Card>
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}

const useS = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  cam: { height: 300, borderRadius: radius.lg, overflow: "hidden", backgroundColor: c.surfaceInverse },
}));
