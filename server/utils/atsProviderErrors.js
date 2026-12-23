export function getATSProviderBillingError(error, role) {
  const codes = [error.code, error.type, error.error?.code, error.error?.type];
  if (!codes.includes("billing_not_active")) return null;

  return {
    type: "ATS_PROVIDER_BILLING_INACTIVE",
    error: role === "admin"
      ? "OpenAI API billing is inactive. Check billing for the organization that pays for this API key."
      : "The ATS service is unavailable due to a provider billing issue. Please contact support.",
  };
}
