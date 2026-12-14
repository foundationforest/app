// What the AI is told when a shared profile has too few credits for something it asked: which
// profile, what the write costs where its host said, and what the person does. A profile's credits
// are its own, held at its host: credits the person bought are not in it until they add some to that
// profile in the Forest app. Never a host or a folder id, as everything the connector says.

/**
 * The words for the profile labelled `label` short of credits: `price`, decimal credits, where the
 * host gave the write's price; `nothing`, what was not done.
 */
export function shortOfCredits(label: string, price: string | null, nothing: string): string {
  const costs = price === null ? '' : `: this costs ${price} credits`
  return `The profile ${label} has too few credits of its own for this${costs}. Ask the person to add credits to ${label} in the Forest app, then try again. ${nothing}`
}
