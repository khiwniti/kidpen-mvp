-- packages/db/migrations/0007_pgvector_curriculum.sql
-- Enable pgvector extension and create curriculum embeddings table for RAG.

BEGIN;

-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- curriculum_embeddings: stores vector embeddings for knowledge components
CREATE TABLE IF NOT EXISTS curriculum_embeddings (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  kc_id uuid NOT NULL REFERENCES knowledge_components(id) ON DELETE CASCADE,
  embedding vector(1536) NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  source_text text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT curriculum_embeddings_kc_unique UNIQUE (kc_id)
);

-- HNSW index for cosine similarity search
CREATE INDEX IF NOT EXISTS curriculum_embeddings_cosine_idx
  ON curriculum_embeddings USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);

-- Helper function: semantic search for knowledge components (RAG)
CREATE OR REPLACE FUNCTION public.search_knowledge_components(
  p_query_embedding vector(1536), p_match_count int DEFAULT 5, p_subject text DEFAULT NULL
)
RETURNS TABLE (kc_id uuid, ipst_standard_code text, name_th text, name_en text,
  description_th text, grade_level int, similarity float, course_id uuid) AS $$
BEGIN
  RETURN QUERY
  SELECT ke.kc_id, kc.ipst_standard_code, kc.name_th, kc.name_en, kc.description_th,
    kc.grade_level, 1 - (ke.embedding <=> p_query_embedding)::float AS similarity, kc.course_id
  FROM curriculum_embeddings ke
  JOIN knowledge_components kc ON kc.id = ke.kc_id
  JOIN courses c ON c.id = kc.course_id
  WHERE (p_subject IS NULL OR c.subject = p_subject)
  ORDER BY ke.embedding <=> p_query_embedding
  LIMIT p_match_count;
END;
$$ LANGUAGE plpgsql;

-- Helper function: find related knowledge components
CREATE OR REPLACE FUNCTION public.find_related_kcs(p_kc_id uuid, p_match_count int DEFAULT 5)
RETURNS TABLE (related_kc_id uuid, ipst_standard_code text, name_th text, grade_level int, similarity float) AS $$
DECLARE v_embedding vector(1536);
BEGIN
  SELECT embedding INTO v_embedding FROM curriculum_embeddings WHERE kc_id = p_kc_id;
  IF v_embedding IS NULL THEN RAISE EXCEPTION 'No embedding found for KC: %', p_kc_id; END IF;
  RETURN QUERY
  SELECT ke.kc_id, kc.ipst_standard_code, kc.name_th, kc.grade_level,
    1 - (ke.embedding <=> v_embedding)::float AS similarity
  FROM curriculum_embeddings ke
  JOIN knowledge_components kc ON kc.id = ke.kc_id
  WHERE ke.kc_id != p_kc_id
  ORDER BY ke.embedding <=> v_embedding
  LIMIT p_match_count;
END;
$$ LANGUAGE plpgsql;

-- Helper function: get KC with embedding for tutoring context
CREATE OR REPLACE FUNCTION public.get_kc_with_embedding(p_kc_id uuid)
RETURNS TABLE (kc_id uuid, ipst_standard_code text, name_th text, name_en text,
  description_th text, description_en text, grade_level int, bkt_params jsonb, difficulty numeric,
  prerequisite_kc_ids uuid[], course_id uuid, embedding vector(1536), source_text text) AS $$
BEGIN
  RETURN QUERY
  SELECT kc.id, kc.ipst_standard_code, kc.name_th, kc.name_en, kc.description_th, kc.description_en,
    kc.grade_level, kc.bkt_params, kc.difficulty, kc.prerequisite_kc_ids, kc.course_id, ce.embedding, ce.source_text
  FROM knowledge_components kc
  LEFT JOIN curriculum_embeddings ce ON ce.kc_id = kc.id
  WHERE kc.id = p_kc_id;
END;
$$ LANGUAGE plpgsql;

-- Helper function: batch upsert embeddings (for embedding pipeline)
CREATE OR REPLACE FUNCTION public.upsert_curriculum_embeddings(p_embeddings jsonb)
RETURNS TABLE (kc_id uuid, success boolean) AS $$
DECLARE v_entry jsonb;
BEGIN
  FOR v_entry IN SELECT * FROM jsonb_array_elements(p_embeddings) LOOP
    BEGIN
      INSERT INTO curriculum_embeddings (kc_id, embedding, source_text, metadata)
      VALUES (
        (v_entry->>'kc_id')::uuid, (v_entry->>'embedding')::vector,
        v_entry->>'source_text', COALESCE((v_entry->>'metadata')::jsonb, '{}'::jsonb)
      )
      ON CONFLICT (kc_id) DO UPDATE SET embedding = EXCLUDED.embedding, source_text = EXCLUDED.source_text,
        metadata = EXCLUDED.metadata, created_at = now();
      kc_id := (v_entry->>'kc_id')::uuid; success := true;
    EXCEPTION WHEN OTHERS THEN
      kc_id := (v_entry->>'kc_id')::uuid; success := false;
    END;
  END LOOP;
  RETURN;
END;
$$ LANGUAGE plpgsql;

GRANT SELECT ON curriculum_embeddings TO authenticated;
GRANT EXECUTE ON FUNCTION public.search_knowledge_components TO authenticated;
GRANT EXECUTE ON FUNCTION public.find_related_kcs TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_kc_with_embedding TO authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_curriculum_embeddings TO service_role;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO service_role;

COMMIT;