export function isTestMode(): boolean {
  return process.env.DOODLEDO_TEST_MODE === "1";
}

export function isSupabaseConfigured(): boolean {
  if (isTestMode()) return false;
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}

export function isSupabaseAdminConfigured(): boolean {
  if (isTestMode()) return false;
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
}

export function isGeminiConfigured(): boolean {
  if (isTestMode()) return false;
  return Boolean(process.env.GEMINI_API_KEY);
}
