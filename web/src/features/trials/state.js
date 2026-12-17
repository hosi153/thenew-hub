export const trialState = {
  items: [],
  loaded: false,
  usingSeed: false,
  filter: '전체',
  viewingId: null,
};

export function replaceTrialItems(items){
  trialState.items = items.slice();
}
