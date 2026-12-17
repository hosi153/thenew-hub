import { createCollectionRepository } from '../../data/collection-repository.js';

/* 체험단 모음. 누구나 추가할 수 있고(규칙이 형식을 검사), 수정·삭제는
   관리자 비밀번호로만 된다. 작은 모음이라 한 번에 다 불러온다. */
export const TRIAL_COLLECTION = 'trialCampaigns';
const repo = createCollectionRepository(TRIAL_COLLECTION);

export const loadAllTrials = () => repo.loadAll();
export const saveTrial = (id, data, onStatus) => repo.save(id, data, onStatus);
export const deleteTrial = (id, onStatus) => repo.delete(id, onStatus);
export const createTrialId = () => repo.createId();
