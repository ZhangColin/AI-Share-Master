-- 创建用户数据表（JSONB存储完整用户数据）
CREATE TABLE IF NOT EXISTS public.user_data (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 启用RLS（行级安全）
ALTER TABLE public.user_data ENABLE ROW LEVEL SECURITY;

-- 允许认证用户读写自己的数据
CREATE POLICY "users can read own data"
  ON public.user_data FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "users can insert own data"
  ON public.user_data FOR INSERT
  WITH CHECK (auth.uid() = id);

CREATE POLICY "users can update own data"
  ON public.user_data FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);
