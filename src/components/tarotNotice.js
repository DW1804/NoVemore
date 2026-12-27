import DataService from '../services/DataService';
import { tarotDisclosure } from '../lib/tarotDisclosure';

export const tarotNotice = tarotDisclosure(DataService);
