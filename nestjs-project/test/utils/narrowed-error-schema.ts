/** The documented schema of an error response that can carry `codes`. */
export function narrowedTo(codes: string[]) {
  return {
    allOf: [
      { $ref: '#/components/schemas/ApiErrorEnvelope' },
      { properties: { error: { type: 'string', enum: codes } } },
    ],
  };
}
