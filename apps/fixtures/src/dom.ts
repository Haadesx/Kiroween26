/** Element lookups for the fixture pages. Throws loudly if the markup and the code drift apart. */

export function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (element === null) {
    throw new Error(`fixture markup is missing #${id}`);
  }
  return element as T;
}

export function slot(name: string): HTMLElement {
  const element = document.querySelector<HTMLElement>(`[data-slot="${name}"]`);
  if (element === null) {
    throw new Error(`fixture markup is missing [data-slot="${name}"]`);
  }
  return element;
}
