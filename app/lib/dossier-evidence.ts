export const evidenceBytesPerMb = 1024 * 1024;
export const evidenceRequestBytes = 4 * evidenceBytesPerMb;
export const evidencePartBytes = 3 * evidenceBytesPerMb;
export const actaRequirementId = "gob-08";
export const actaEvidenceLimitMb = 25;
export const maxEvidenceParts = Math.ceil(actaEvidenceLimitMb * evidenceBytesPerMb / evidencePartBytes);
export const dossierCommentMaxLength = 4000;
export const dossierComplementLimitMb = 4;

export function evidenceLimitMb(requirementId: string, configuredMb: number) {
  if (requirementId === actaRequirementId && configuredMb >= actaEvidenceLimitMb) return actaEvidenceLimitMb;
  return Math.min(evidenceRequestBytes / evidenceBytesPerMb, configuredMb);
}
