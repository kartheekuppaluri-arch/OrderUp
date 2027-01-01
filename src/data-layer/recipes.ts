import type { Handovers, Recipe, RecipeBook, RingKind } from '@/utils/recipes';
import { answer, ClubError } from './errors';
import { supabase } from './supabase';

const ask = <T>(name: string, args: Record<string, unknown>) => answer(supabase().rpc(name, args)) as Promise<T>;

export async function loadRecipes(club: string): Promise<RecipeBook> {
  const [recipes, lineage] = await Promise.all([
    answer(supabase().from('recipes').select('id, project_id, facts, serves, went_well, went_badly, next_time, closed_by, closed_at, reopened_at, revision')
      .eq('club_id', club).order('closed_at', { ascending: false })),
    answer(supabase().from('projects').select('id, made_from').eq('club_id', club).not('made_from', 'is', null).is('deleted_at', null)),
  ]);
  return { recipes, lineage } as RecipeBook;
}

export interface Review {
  serves: number | null;
  went_well: string;
  went_badly: string;
  next_time: string;
}
export const closeEvent = (project: string, review: Review) =>
  ask<string>('close_event', { p_project: project, p_serves: review.serves, p_well: review.went_well, p_badly: review.went_badly, p_next: review.next_time });
export async function changeReview(was: Recipe, review: Review): Promise<void> {
  const rows = (await answer(supabase().from('recipes').update(review).eq('id', was.id).eq('revision', was.revision).select('id'))) as unknown[];
  if (rows.length === 0) throw new ClubError('refused', 'Somebody changed this meanwhile. It now shows their version, so look again.');
}
/** The new event's id is chosen before the first try, so a second try makes no second event. */
export const startFrom = (recipe: string, id: string, name: string, start: string, parts: string[]) =>
  ask<string>('start_from_recipe', { p_recipe: recipe, p_id: id, p_name: name, p_start: start, p_parts: parts });

export const loadHandovers = (club: string) => ask<Handovers>('get_handovers', { p_club: club });
export const startHandover = (club: string, from: string, id: string, note: string) => ask<void>('start_handover', { p_club: club, p_from: from, p_id: id, p_note: note });
export const offerKey = (handover: string, kind: RingKind, project: string | null, to: string) =>
  ask<void>('offer_key', { p_handover: handover, p_kind: kind, p_project: project, p_to: to });
export const answerKey = (key: string, accept: boolean) => ask<void>('answer_key', { p_key: key, p_accept: accept });
export const finishHandover = (handover: string) => ask<void>('finish_handover', { p_handover: handover });
export const cancelHandover = (handover: string) => ask<void>('cancel_handover', { p_handover: handover });
export const editNote = (handover: string, was: string, note: string) => ask<void>('edit_handover_note', { p_handover: handover, p_was: was, p_note: note });
