import {
  addDoc, collection, deleteDoc, doc, getDoc, onSnapshot, query, updateDoc, where,
} from 'firebase/firestore';
import { db } from '../firebase';
import { COLLECTIONS } from '../constants';
import { quotationFromDoc, quotationToMap } from '../models/quotation';

const col = () => collection(db, COLLECTIONS.quotations);

export async function createQuotation(q) {
  const ref = await addDoc(col(), quotationToMap(q));
  return ref.id;
}
export const updateQuotation = (id, q) => updateDoc(doc(db, COLLECTIONS.quotations, id), quotationToMap(q));
export const deleteQuotation = (id) => deleteDoc(doc(db, COLLECTIONS.quotations, id));

export async function getQuotation(id) {
  const snap = await getDoc(doc(db, COLLECTIONS.quotations, id));
  return snap.exists() ? quotationFromDoc(snap.data(), snap.id) : null;
}

/* No orderBy in the Firestore queries, on purpose:
   - `where('createdByUid') + orderBy('quotationDate')` needs a composite index; without it the query
     fails and no quotation loads ("The query requires an index");
   - orderBy silently drops documents that lack the field.
   So everything is fetched and sorted here, newest first. */
const byDateDesc = (a, b) => b.quotationDate - a.quotationDate;
const mapSnap = (snap) => snap.docs.map((d) => quotationFromDoc(d.data(), d.id)).sort(byDateDesc);

export function watchAllQuotations(cb, onError) {
  return onSnapshot(query(col()), (s) => cb(mapSnap(s)), onError);
}

export function watchEmployeeQuotations(uid, cb, onError) {
  return onSnapshot(
    query(col(), where('createdByUid', '==', uid)),
    (s) => cb(mapSnap(s)),
    onError,
  );
}
