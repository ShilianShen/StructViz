import { validateSetFamily } from './validation.js';

export function prepareSetFamily(data) {
  validateSetFamily(data);
  const byId = new Map();
  const elements = data.elements.map((item, index) => {
    if (byId.has(item.id)) throw new Error(`Duplicate element ID: ${item.id}`);
    const element = { id: item.id, label: item.label ?? item.id, index, data: item, sets: [] };
    byId.set(item.id, element);
    return element;
  });
  const setById = new Map();
  const sets = data.sets.map((item, index) => {
    if (setById.has(item.id)) throw new Error(`Duplicate set ID: ${item.id}`);
    const set = { id: item.id, label: item.label ?? item.id, index, data: item, members: [] };
    setById.set(item.id, set);
    for (const id of item.members) {
      const element = byId.get(id);
      if (!element) throw new Error(`Set ${item.id} references an unknown element: ${id}`);
      set.members.push(element);
      element.sets.push(set);
    }
    return set;
  });
  return { data, elements, sets, byId, setById };
}
