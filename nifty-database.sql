--
-- PostgreSQL database dump
--

\restrict 7CcT4c7eBBEy2CC8FMSW4lavMGGs5JhzuKj0fXVCYZOBeYhAgbklmXTl1dsXxbh

-- Dumped from database version 17.12
-- Dumped by pg_dump version 17.12

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

ALTER TABLE IF EXISTS ONLY public.refresh_tokens DROP CONSTRAINT IF EXISTS refresh_tokens_user_id_users_id_fk;
ALTER TABLE IF EXISTS ONLY public.broker_tokens DROP CONSTRAINT IF EXISTS broker_tokens_connected_by_users_id_fk;
DROP INDEX IF EXISTS public.users_email_unique;
DROP INDEX IF EXISTS public.refresh_tokens_user_idx;
DROP INDEX IF EXISTS public.refresh_tokens_hash_unique;
DROP INDEX IF EXISTS public.refresh_tokens_family_idx;
ALTER TABLE IF EXISTS ONLY public.users DROP CONSTRAINT IF EXISTS users_pkey;
ALTER TABLE IF EXISTS ONLY public.refresh_tokens DROP CONSTRAINT IF EXISTS refresh_tokens_pkey;
ALTER TABLE IF EXISTS ONLY public.broker_tokens DROP CONSTRAINT IF EXISTS broker_tokens_pkey;
ALTER TABLE IF EXISTS ONLY drizzle.__drizzle_migrations DROP CONSTRAINT IF EXISTS __drizzle_migrations_pkey;
ALTER TABLE IF EXISTS drizzle.__drizzle_migrations ALTER COLUMN id DROP DEFAULT;
DROP TABLE IF EXISTS public.users;
DROP TABLE IF EXISTS public.refresh_tokens;
DROP TABLE IF EXISTS public.broker_tokens;
DROP SEQUENCE IF EXISTS drizzle.__drizzle_migrations_id_seq;
DROP TABLE IF EXISTS drizzle.__drizzle_migrations;
DROP SCHEMA IF EXISTS drizzle;
--
-- Name: drizzle; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA drizzle;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: __drizzle_migrations; Type: TABLE; Schema: drizzle; Owner: -
--

CREATE TABLE drizzle.__drizzle_migrations (
    id integer NOT NULL,
    hash text NOT NULL,
    created_at bigint
);


--
-- Name: __drizzle_migrations_id_seq; Type: SEQUENCE; Schema: drizzle; Owner: -
--

CREATE SEQUENCE drizzle.__drizzle_migrations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: __drizzle_migrations_id_seq; Type: SEQUENCE OWNED BY; Schema: drizzle; Owner: -
--

ALTER SEQUENCE drizzle.__drizzle_migrations_id_seq OWNED BY drizzle.__drizzle_migrations.id;


--
-- Name: broker_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.broker_tokens (
    provider text NOT NULL,
    access_token_enc text NOT NULL,
    account_id text,
    account_name text,
    expires_at timestamp with time zone NOT NULL,
    connected_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: refresh_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.refresh_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    family_id uuid NOT NULL,
    token_hash text NOT NULL,
    remember boolean DEFAULT false NOT NULL,
    user_agent text,
    ip text,
    family_created_at timestamp with time zone NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone,
    revoked_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    email text NOT NULL,
    password_hash text NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    failed_login_count integer DEFAULT 0 NOT NULL,
    locked_until timestamp with time zone,
    last_login_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: __drizzle_migrations id; Type: DEFAULT; Schema: drizzle; Owner: -
--

ALTER TABLE ONLY drizzle.__drizzle_migrations ALTER COLUMN id SET DEFAULT nextval('drizzle.__drizzle_migrations_id_seq'::regclass);


--
-- Data for Name: __drizzle_migrations; Type: TABLE DATA; Schema: drizzle; Owner: -
--

COPY drizzle.__drizzle_migrations (id, hash, created_at) FROM stdin;
1	634189201321745479ab78af7dc29cb73da3a9441584538c4b7f705ef07c0f0a	1798458286534
2	690fb29d7860857437b7907e942e9a53f5a4df83216d63ecd725497266389ab1	1798463303776
\.


--
-- Data for Name: broker_tokens; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.broker_tokens (provider, access_token_enc, account_id, account_name, expires_at, connected_by, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: refresh_tokens; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.refresh_tokens (id, user_id, family_id, token_hash, remember, user_agent, ip, family_created_at, expires_at, used_at, revoked_at, created_at) FROM stdin;
b4c17ac0-e268-4656-886e-36a98f154b9f	c3db68fc-4521-4cff-9b67-27c63b64a57a	15181972-77b0-48cb-8d65-db27664ae100	beb5130bd0f23f50d34dcd4c97b5822d8af67cb34fd5a5ab929a9ec8b0370380	f	node	::1	2026-12-28 11:45:36.827+00	2027-01-04 11:45:36.827+00	\N	\N	2026-12-28 11:45:36.837427+00
d583a571-9dda-4e72-94ec-5468b820d85d	c3db68fc-4521-4cff-9b67-27c63b64a57a	bb712ab8-2274-434d-9d92-db42b31c148d	c074c9d64b3ef2e80087509c3918068fb48a1cd0371c7b962db9861b6f5cb7b5	t	node	::1	2026-12-28 11:45:37.453+00	2027-01-27 11:45:37.453+00	\N	\N	2026-12-28 11:45:37.457954+00
1d6a4396-84e2-4dad-b5a5-55f64f5abb74	814807a5-48fb-4544-bd4f-1b922221dd87	f25f6863-b414-4f85-af7f-a71a91bd165e	b7ba32043a4af85e8247998ec241c4dc02337527dc73d6ff07274b20598605aa	f	node	::1	2026-12-28 11:48:36.694+00	2027-01-04 11:48:36.694+00	\N	\N	2026-12-28 11:48:36.70709+00
8eb7c403-5108-42d8-be10-d18825842747	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	98481b120ee91ac07cbf669f50eae97f59fa87fa3ba98179e2626f72bdcc5aa6	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 12:04:29.535+00	2026-12-28 12:05:03.324+00	\N	2026-12-28 12:04:29.36043+00
c2a052ee-fba0-469d-82d6-9557e90be04e	814807a5-48fb-4544-bd4f-1b922221dd87	f790d9ad-c726-4e7a-b5f9-0c103a64f2e2	cec4e66d5d4c249018f290e0d735acbbba5e46fef9f6a9672d91b5d418d2ff07	t	node	::1	2026-12-28 11:48:36.996+00	2027-01-27 11:48:36.996+00	2026-12-28 11:48:37.035+00	2026-12-28 11:48:37.11+00	2026-12-28 11:48:37.006364+00
b4b990cc-b705-4d38-b311-3cc38a9d7d10	814807a5-48fb-4544-bd4f-1b922221dd87	f790d9ad-c726-4e7a-b5f9-0c103a64f2e2	2aed6cd708139984ffa2ebd633ed9d7dd28816e9828c94e4c282e722aaafc864	t	node	::1	2026-12-28 11:48:36.996+00	2027-01-27 11:48:37.058+00	2026-12-28 11:48:37.085+00	2026-12-28 11:48:37.11+00	2026-12-28 11:48:37.046625+00
7f495480-86ef-4a9a-becd-889966c4f346	814807a5-48fb-4544-bd4f-1b922221dd87	f790d9ad-c726-4e7a-b5f9-0c103a64f2e2	162483f60fa315f8084da7a682b462fb07f55c815425b3077b258e2f01856375	t	node	::1	2026-12-28 11:48:36.996+00	2027-01-27 11:48:37.095+00	\N	2026-12-28 11:48:37.11+00	2026-12-28 11:48:37.091507+00
0085e9bf-2758-440e-be47-900f9c5d0595	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	959bb6b6c413d9d4996dd5ef86ea3fbf4f8766a108f8890db0e18e879672c7c3	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 12:05:03.351+00	2026-12-28 12:10:59.953+00	\N	2026-12-28 12:05:03.339964+00
68635ae9-7c5d-4853-b7cc-7c39d92b64dd	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	b668a98c-bffb-4871-89cb-acd738f0fb7d	6539ca44f3922a4d5a8dd0872db187eebbd605b902f8a4e528cef4ac23b3637d	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:55:56.767+00	2027-01-04 11:55:56.767+00	2026-12-28 11:56:05.15+00	2026-12-28 11:56:15.137+00	2026-12-28 11:55:56.7751+00
3021c765-afe4-471c-9db3-003c38f00054	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	b668a98c-bffb-4871-89cb-acd738f0fb7d	78a0fddf7f7ea7b7acb74d4269a61b23a1f0c62f67114b121091099ff551a3e0	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:55:56.767+00	2027-01-04 11:56:05.182+00	\N	2026-12-28 11:56:15.137+00	2026-12-28 11:56:05.171776+00
734069bf-d12f-4b3f-9c1c-62fbdcbd9e45	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	6bfa77db60453283d99a4e8715bd41610772295a08b5bac97afa047708df7ed8	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 11:56:31.499+00	2026-12-28 11:57:55.694+00	\N	2026-12-28 11:56:31.532456+00
bb59884b-0252-46a5-bda8-93dbb44fc9a6	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	8dff0ab687595d9c99ceda73cc582a1e9a42ea4ebe527604b5374723f8900f47	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 11:57:55.797+00	2026-12-28 11:58:01.351+00	\N	2026-12-28 11:57:55.727436+00
66bd7a1b-4a7e-4264-b414-6a8537bc3de2	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	1982243cb9d88635f500ee7e99224dbf465bc4ac8dd7700dc7e801386f03ec44	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 11:58:01.409+00	2026-12-28 12:02:39.925+00	\N	2026-12-28 11:58:01.374961+00
e2c27c99-4f18-442d-a98d-a52a84e6c3c1	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	8bb864fed69827b2b2a3a6de9dcd2d4c6b9eff9cf203c92e40708976679823e6	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 12:00:38.309+00	2026-12-28 12:02:40.08+00	\N	2026-12-28 12:00:38.312769+00
d4d92e69-8412-492c-85ba-c9b0ff4b28d7	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	55a495d4c5d0fd4c73b44483cf04a0f1f2e93899e963c2da71b5632e309e0aa4	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 12:02:40.012+00	2026-12-28 12:04:29.264+00	\N	2026-12-28 12:02:39.946879+00
287701be-6efa-4fc2-803d-53a14ea50640	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	7cd17e245931e1c476eb7ec87c5411cd66d7ba7a4f83e541e6a4331d2e41e2c9	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 12:11:00.094+00	2026-12-28 12:13:31.843+00	\N	2026-12-28 12:11:00.00618+00
c56a220a-29ac-49be-8679-56f2518f917e	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	57e691d38037142a7c0ba22fba4a3c56bf9b7bf7450e5fd0eda78fb8b9adf7e6	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 12:02:40.097+00	2026-12-28 12:16:40.442+00	\N	2026-12-28 12:02:40.088446+00
3068694f-035a-470a-b720-279607f89868	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	281c6c60bffd7dc398fd962137266e414deb71ec51c1d328ed4bcf5a86b1fb5a	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 12:13:31.891+00	2026-12-28 12:16:58.027+00	\N	2026-12-28 12:13:31.857148+00
c13f4bcf-a997-408e-b6de-a7cd5f6b2f0e	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	eed9c31e507d89556a16fcd73208606d406a2b9f4657ff918d8b07d9bfb3f6c0	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 12:16:58.068+00	2026-12-28 12:17:54.582+00	\N	2026-12-28 12:16:58.057735+00
be366cdf-4b92-4d80-a905-7caebcca1fd6	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	7fe13bb67edb77ac35087dc86f15da58c2c2f59762a53935161ea8ca34558bd2	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 12:16:40.507+00	2026-12-28 12:20:41.217+00	\N	2026-12-28 12:16:40.45168+00
183c24da-f936-4a24-84ee-b1540cbe346f	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	5984e52e350c64c71a31d18a5852500632366370a5b73cbab34c9a0b4eac09c1	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 12:20:41.271+00	2026-12-28 12:28:17.258+00	\N	2026-12-28 12:20:41.237406+00
e56b0ffe-5be9-471a-8a8e-c63cdf02409b	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	0383823cc51f2fdcfd41f86a47d4db8799a1081b185209b88e875f506f65c4ed	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 12:17:54.614+00	2026-12-28 12:29:01.878+00	\N	2026-12-28 12:17:54.603819+00
f79fef86-993d-4cc0-ae74-77a122246dfa	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	22f756743c7f2e9d22978521b7a1e3502476bbf5d2c47e1f8e029fc0215205bd	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 12:29:01.955+00	2026-12-28 12:29:24.209+00	\N	2026-12-28 12:29:01.905359+00
9b903c3d-27df-4f0b-b58c-3f716abfa8f8	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	6abad99eb1e48c5b25eec26e5fba567d492a83348744bca4aba775759ce77d3a	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 12:29:24.258+00	2026-12-28 12:29:38.273+00	\N	2026-12-28 12:29:24.227154+00
f98716a4-4247-44a1-843d-9499b4186d4e	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	cf7879e8fe4d8265363aa82d3f250eb3887bb85a6ee8613d6a1db156ac522344	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 12:28:17.317+00	2026-12-28 12:42:17.959+00	\N	2026-12-28 12:28:17.279348+00
6a84a1ae-58f9-4f22-8164-6daa1eccab99	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	639c291c4414f918b3b73015d15e15984a616fbd7bb102c54298ceeb60b794c8	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 12:29:38.307+00	2026-12-28 12:43:38.453+00	\N	2026-12-28 12:29:38.295059+00
dfb4de05-bf52-491b-9d88-57d73e2610be	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	e2d8415343611f224dc7075adfd0c29133e4ab523d30ace67404411da54aa622	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 12:42:17.974+00	2026-12-28 12:56:18.896+00	\N	2026-12-28 12:42:17.966864+00
c57e2e04-3dd1-4048-a33a-ef78af406524	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	729ed99b1d51df8c57e854d82168f352de8359fb87f4b8acb091753d7984b4dc	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 12:43:38.463+00	2026-12-28 12:57:38.515+00	\N	2026-12-28 12:43:38.462731+00
caf32e16-c14c-4cbe-bfec-78663b249311	133ae110-10b0-4c92-9a6b-d5ab84d7358e	e0b80eeb-29f9-4423-b3da-d4fef5f88f6e	6c2613015a1e5328bbe91cb939c7b4551b241bd0bc0eba92d633249203510f6b	f	node	::1	2026-12-28 13:09:14.069+00	2027-01-04 13:09:14.069+00	\N	\N	2026-12-28 13:09:14.077297+00
a7fcdc93-24f9-4cbb-a16a-306a305c3147	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	daa78f83143e61968c8b1d16f865eda9b369ed5428ee8e566de8a2182511e511	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 12:56:18.909+00	2026-12-28 13:09:44.724+00	\N	2026-12-28 12:56:18.903731+00
196c88e1-71d7-4f58-8045-24b2087d23f6	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	8de5d87385e2aaeb46eecc6b920ea9b43a1cde539c0e58ae663f8f90f607db14	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 12:57:38.522+00	2026-12-28 13:09:44.882+00	\N	2026-12-28 12:57:38.519203+00
9d3b83d0-0d2e-4224-bd8d-da5dfc6b07d4	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	9f6e5a8b15b60e0cabaed44af4c6a9977b378725a7388a88558a795ec4f2ad55	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 13:09:44.798+00	2026-12-28 13:09:58.419+00	\N	2026-12-28 13:09:44.770773+00
04fc2962-549c-4c6a-aec4-e33f0f42ba41	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	ed41d850e210c44c9252ce141a4ace2e4a151e817ff2b1490b7cd5a742b83637	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 13:09:44.925+00	2026-12-28 13:11:34.289+00	\N	2026-12-28 13:09:44.915191+00
5f0e0090-2908-461d-ab3e-1243dfb39dfb	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	9e778aeda7dd3db83d5cada26a4c5153be5dad3fb5ae34642397d8c7f0126d90	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 13:09:58.441+00	2026-12-28 13:11:34.398+00	\N	2026-12-28 13:09:58.432583+00
a5ee5f00-c790-4f1f-82b9-b0b68e225e0d	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	2cd0a70cf8f14d8a638314ecaf7acf084842d811a040c4a1e5a5c209fd3cbf60	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 13:11:34.366+00	2026-12-28 13:11:35.497+00	\N	2026-12-28 13:11:34.336806+00
376009a0-67fc-462f-bbfa-5cc926bef932	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	866a2c02494a7fe237b23b72f23ef6a6a5295770b0e82c01d7f51e0f90cec83c	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 13:11:34.443+00	2026-12-28 13:11:36.22+00	\N	2026-12-28 13:11:34.424203+00
5f46e0d3-5215-4e31-8704-4fddd619ebbd	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	f427409933d955130a386debdc990e0b7b74df57318cbcb9d8f3f386b00f062c	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 13:11:35.517+00	2026-12-28 13:12:55.104+00	\N	2026-12-28 13:11:35.512253+00
776b8526-f2e1-4a1b-a08a-704a83b824ec	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	501a9df41b11fdf12e3e50c38eeacc133376be1c7d12eea372dce0ed4e71937b	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 13:11:36.246+00	2026-12-28 13:14:08.004+00	\N	2026-12-28 13:11:36.237054+00
828ece9e-bdbf-4d6d-bddd-d62a17d7dd0e	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	cdfbb74f2d96e1a29c66536c63ba4a338805ecdfae36e6641c159b305d77b451	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 13:12:55.138+00	2026-12-28 13:14:07.993+00	\N	2026-12-28 13:12:55.124365+00
3f6b07d0-0ac7-4673-a7cb-f54ffe14fc95	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	1b2e423be41a9ca2fb899f793ee1d7631660999a72e6f16fda25776a03713d09	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 13:14:08.072+00	2026-12-28 13:14:10.038+00	\N	2026-12-28 13:14:08.037845+00
d3495909-4d0e-4500-98c3-653a16fc84f0	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	7f0feb8fff4c40506987f0d17703a3258013f90d2338a77511e5fc0a345b7b48	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 13:14:08.067+00	2026-12-28 13:14:10.053+00	\N	2026-12-28 13:14:08.034569+00
92cba57c-d2e0-4260-aa91-3674a6c5907b	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	00afa8aff2e846c9a147fe44785bdf6bcf640ed22299cac0ffe08181f9527163	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 13:14:10.085+00	2026-12-28 13:14:22.743+00	\N	2026-12-28 13:14:10.068357+00
051dec30-9b7a-42af-a3b4-831da8e8a620	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	1137b4b478f2d8d952c857007a9ecbd79ba2840fe669cb67d1eecce0501d99b6	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 13:14:22.771+00	2026-12-28 13:16:05.453+00	\N	2026-12-28 13:14:22.754941+00
53bef75b-632f-4f44-9e23-e89526a7a4a6	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	34cf49f469804833a8162059f64575015480326131abd98d8e2dcb2297716788	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 13:16:05.486+00	2026-12-28 13:20:05.332+00	\N	2026-12-28 13:16:05.472506+00
fe4cc642-30d0-40ba-a4e8-a43febcd8b63	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	25fe603864b6a378d09afc6ea17be1993b6813597e30c200d1ff0474d3399961	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 13:20:05.407+00	2026-12-28 13:21:25.921+00	\N	2026-12-28 13:20:05.372543+00
632ab8f7-0f08-4533-8ba2-a33bdb7aa100	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	69be6741be70e5c82c2bebe3ee16e1ffc436326aeadbee7c721682a7d2fd2efe	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 13:21:25.947+00	2026-12-28 13:25:04.32+00	\N	2026-12-28 13:21:25.933399+00
96887387-427f-40ca-9883-8086e1b7fca2	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	11a20d8b9b0db445a91956b0df55d7cd180506551693412e25f2b4451f19112e	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 13:25:04.356+00	2026-12-28 13:26:23.701+00	\N	2026-12-28 13:25:04.341+00
7611be4e-02d7-4757-879c-4dada0038f9d	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	24671f1c75be171f5480c6c05c749c5ced25b258bb30ddd4f6ca5707157e99dd	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 13:14:10.09+00	2026-12-28 13:26:23.712+00	\N	2026-12-28 13:14:10.071836+00
b0e613a5-0b3f-415c-b28e-2c471b9b1c2a	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	869f6c554577e0da6e4e7b28e3d172a1dd69d26e9d4ebe88009172013e845603	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 13:26:23.787+00	2026-12-28 13:26:27.19+00	\N	2026-12-28 13:26:23.757008+00
5258e1d8-3b7e-4928-a5e6-be3091be495b	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	021056f13acdf1e81ead2eed5621ca820e011ea48b5d76cbd033f52596ce4ec9	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 13:26:27.239+00	2026-12-28 13:40:27.883+00	\N	2026-12-28 13:26:27.206489+00
6e0fa55c-38e9-4620-86a2-c9819cbb403b	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	f65635091534e5bae5d2cdfdc5e2fe1c472a83d58d18ce37856f693d48d4ebb6	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 13:26:23.776+00	2026-12-28 13:26:27.174+00	\N	2026-12-28 13:26:23.732437+00
c1a2d4bf-810e-4127-8a74-e74703a3332e	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	b65cd15e7495edb8aa427a38e42e5eb89955af45b5eb0ca8f1d9bf137b027e78	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 13:26:27.225+00	2026-12-28 13:26:34.136+00	\N	2026-12-28 13:26:27.193409+00
5dc86751-d39f-4932-b22d-15608c2c1745	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	1e9cb9ce5b1ab503b9b04edf84abf219e0bb0f7548bae3b8d2a7d37269ee13ee	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 13:26:34.187+00	2026-12-28 13:35:28.738+00	\N	2026-12-28 13:26:34.158974+00
b3268a3f-2e30-4449-8821-3316dfe969ee	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	3d6c5a1d5942e0e24a118bc5c9975234df7a15cfc98f68ac5f34d814e292febf	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 13:35:28.783+00	2026-12-28 13:49:28.985+00	\N	2026-12-28 13:35:28.76751+00
67abed68-cc29-4f0f-8738-dab43c7254e7	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	3625c4927642b5be8352e154672429071a66c2c03717df1c4b7b5082a1a97b0d	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 13:40:27.898+00	2026-12-28 13:54:28.005+00	\N	2026-12-28 13:40:27.890248+00
cfa3d5bd-d700-48d7-9207-89954463afbc	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	a8759a3c7cfed6d31cca05aa85d1ecb9eef8ef45b9673c309f38a9a4443b9b87	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 13:54:28.024+00	2026-12-28 14:01:07.64+00	\N	2026-12-28 13:54:28.012868+00
588733dd-7ea1-48d5-8e46-632430df0607	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	8b3ff51956ab80ab99b48c90b7b797d9841ddbc9e5314713261bd532231461f6	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 14:01:07.763+00	2026-12-28 14:01:08.977+00	\N	2026-12-28 14:01:07.677655+00
99fbca0e-66af-4171-acbd-004ff9baf1c1	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	f1b46655c3fcfcd2da93b285f8d4d5cd8896b9756783c1698a90b17ff9af66ba	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 13:49:29.004+00	2026-12-28 14:03:29.152+00	\N	2026-12-28 13:49:28.991395+00
a185b631-3095-4d08-8acc-e56478c9a1b8	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	53744a07080b38b34827a15467945e68ee2792a6fe4a4795a9f7b259b05c8d64	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:03:29.178+00	2026-12-28 14:03:42.048+00	\N	2026-12-28 14:03:29.166576+00
d95feeeb-ad06-463a-a668-fa8ca1ce409a	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	2845064184b998d67a3c67520882dca4812a6c6f6bfe39465c23baff4fa0faa5	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 14:01:09.007+00	2026-12-28 14:03:42.195+00	\N	2026-12-28 14:01:08.99652+00
047d1bc0-7857-4e33-8817-8449ef18122d	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	2c23076d8b00811154e3a12726eafe55ec7f36b3ce45e1648f61fdf70070244a	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:03:42.106+00	2026-12-28 14:03:45.116+00	\N	2026-12-28 14:03:42.079504+00
afacedd6-38f5-4559-a0d3-3724b205454f	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	d24a760666104b37a1437086bbc82a8fd13f182ef19d15ab20afb1cc3da5696b	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 14:03:42.285+00	2026-12-28 14:03:45.286+00	\N	2026-12-28 14:03:42.23355+00
c0ec3b09-8da7-4f72-89ff-58a4efd31915	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	cb9287b8236fd18e70ce204281ea1c82770c9e0043d4ea77e33c0640b9a98e46	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 14:03:45.31+00	2026-12-28 14:04:25.103+00	\N	2026-12-28 14:03:45.29944+00
1be3acc3-165b-4031-b618-20dc18707224	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	63461d5c7e8307d26dacffdc70175d9409ab88cac05bf31aae3d381670b167a4	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 14:04:25.153+00	2026-12-28 14:04:27.157+00	\N	2026-12-28 14:04:25.119941+00
569726bd-d8c6-4e3a-8eca-4054adec407b	30e477f4-1eec-431a-a9f3-5bb3acef64c4	9ed3cb9a-9df6-4647-884b-cb853aae1714	87d2b75af872a95dd76e11ce8902ebc2048bf3e35c73a06b1aacbe3431bb0083	f	Mozilla/5.0 (Windows NT; Windows NT 10.0; en-US) WindowsPowerShell/5.1.26100.10248	::1	2026-12-28 14:05:04.458+00	2027-01-04 14:05:04.458+00	\N	\N	2026-12-28 14:05:04.463567+00
3b1f7bb2-8124-4593-b4c7-50e5d0784950	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	af72349c6aa31845b6da0b4ce3a67c94b967f7eb2d253ddb275498a436ddda7c	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:03:45.144+00	2026-12-28 14:05:10.066+00	\N	2026-12-28 14:03:45.130516+00
f1aa6fcb-288a-47d1-964e-a4f9fd482de1	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	4a876a764e5dff3057cf27bbad6ccc9fcb0dd098c7685fa0b76a5d7d0add0c4e	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:05:10.081+00	2026-12-28 14:05:13.418+00	\N	2026-12-28 14:05:10.074676+00
88d729b9-36ce-4fb3-b467-706adb602163	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	1a1655e762f3ce3ea73e3e9ab2d4f46fb12e50afb9ff6178dc7693841d6deaab	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:05:13.429+00	2026-12-28 14:05:36.065+00	\N	2026-12-28 14:05:13.425567+00
40560c24-4d8f-462c-9d83-4ae7d1fc8c35	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	34059c66744287f323a125f043aeee51a22a9624783cea84b963c2ace5c2f780	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:05:36.093+00	2026-12-28 14:06:19.25+00	\N	2026-12-28 14:05:36.081681+00
5ce838d9-9839-4024-8ee8-e8e877d47d5e	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	b412814f08d89bd0d97112699672b1e259a5e46a1c91ff509feb9bd0a443034a	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:06:19.265+00	2026-12-28 14:07:26.885+00	\N	2026-12-28 14:06:19.258136+00
215a341e-a463-4352-b79c-2420acd4a324	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	c59b0e5e7c3bb47b5356c04819ac283663070fa02adbc569adf5badd88ef593b	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:07:26.91+00	2026-12-28 14:07:39.754+00	\N	2026-12-28 14:07:26.897083+00
26aac849-019d-406a-9d8d-f4d1c52cae3b	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	404a8dfbf288ffea7bf29c58bac23437934f66188accaf5a8ff896c4ef64ab99	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:07:39.769+00	2026-12-28 14:07:56.754+00	\N	2026-12-28 14:07:39.759765+00
3ebb8ee7-b52e-4f00-970a-4c31afc3fcfc	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	92ff8ea953292de6afb05bfb867d7a2ac1011d19a8645fdfe03ec92b54bb1644	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 14:04:27.2+00	2026-12-28 14:18:27.388+00	\N	2026-12-28 14:04:27.177223+00
42f1d6c9-fa18-4d4a-bf55-825a675a89fc	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	c560b235a6edd8fe978cb3388e5a68fc3c1b75eb24f1e8022351cd813283839c	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:07:56.838+00	2026-12-28 14:08:07.066+00	\N	2026-12-28 14:07:56.813289+00
ad0aa51f-7352-4212-b438-b2e323e56007	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	bf1d5a2ab0d68f2802fad31c6b89c8ac778cae6305a097e1375bd3480b85cfc1	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:08:07.106+00	2026-12-28 14:09:02.222+00	\N	2026-12-28 14:08:07.087204+00
c65a0d99-3969-43a8-8ebd-2ecd613dd499	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	6024128c8ccb6c91acc740ffeee0309eaccc061e21f4c0c9940bd6994829b641	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:09:02.252+00	2026-12-28 14:13:07.026+00	\N	2026-12-28 14:09:02.235028+00
ced5da60-cc0b-4b92-96bd-d633f29b2013	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	dbdc3185572f42789d45226a704620d1eda6b9dd5607a5b1318deba7c9a9613f	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:13:07.049+00	2026-12-28 14:13:33.258+00	\N	2026-12-28 14:13:07.036919+00
9abf88ed-5612-49bd-af53-b317413a88b6	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	2275a00568babf6ab837345f754cb939a666eee54b8daf7e7ed611fa11545ac5	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:13:33.288+00	2026-12-28 14:14:13.731+00	\N	2026-12-28 14:13:33.269988+00
306ad270-23df-49d6-b5a2-5a575431402a	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	349a5f456903d6ab6499f2027b114293400930974d4e6e80a1819a426ad48222	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:14:13.752+00	2026-12-28 14:14:16.172+00	\N	2026-12-28 14:14:13.739548+00
abe03276-7e82-4ef6-b17f-0bb7bfbb3334	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	63e59a1eaf003335df630bdf6ff2f4a8b4d33cde7e72aac4477b2b3fef40a3c9	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:14:16.231+00	2026-12-28 14:14:29.739+00	\N	2026-12-28 14:14:16.22061+00
f82e861f-0cc2-458c-bbb6-7643da6da4bb	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	75d98f2e8e28815d509ca9a0c90a68d156876151c957178a415ca2a923648eef	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:14:29.758+00	2026-12-28 14:15:02.5+00	\N	2026-12-28 14:14:29.750535+00
e8c891aa-811a-49ac-8b4c-e652aa57da41	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	6a87c8e315b0ab7469ca3f5c93aa6756573e1d2fdce667f2349d5ef9fdd5f920	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:15:02.527+00	2026-12-28 14:15:12.988+00	\N	2026-12-28 14:15:02.516414+00
7c378b1f-94a8-4ebc-8dd7-cf5f1306c4d2	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	d27c97395f024e8e15bafc7d1190396ae45f4dbb516b2e83c7873e90c0b20d39	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:15:13.015+00	2026-12-28 14:15:24.148+00	\N	2026-12-28 14:15:13.001649+00
f0a5458a-9a4b-4e2b-b00e-46ea623f55c6	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	a2981d8ed7f7c703aa7d2437b45c12144c191bc82ae82e43f28e21a63d771e09	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:15:24.174+00	2026-12-28 14:15:31.83+00	\N	2026-12-28 14:15:24.159817+00
d0b73684-cf4a-4ce4-87ea-d471eb39d428	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	c3569aa2f26ddf43100214d11b235fa5646d50d218057fb4fc5f27a9225ad8ac	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:15:31.864+00	2026-12-28 14:15:37.143+00	\N	2026-12-28 14:15:31.857683+00
07331deb-1978-43aa-91f0-24821e802623	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	7ee4ec899786fa1fb3e339f7bbf26d0394b09bd320f24532629a0447874b93ab	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:15:37.172+00	2026-12-28 14:15:44.277+00	\N	2026-12-28 14:15:37.161453+00
8b0e8b69-9a12-4e8b-a714-33041a6a9f3b	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	443bc97c67d2bf65d23e479643ba8a238a6011e178719fec62165db7598c36cd	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:15:44.293+00	2026-12-28 14:15:48.545+00	\N	2026-12-28 14:15:44.284377+00
e35e6eb4-0daa-444b-8ec4-42e80a548f45	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	e2396beababa9b9bd38d40025591d352138721d86887594c538996afe8e0f392	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:15:48.573+00	2026-12-28 14:15:59.788+00	\N	2026-12-28 14:15:48.562256+00
8e62d14a-71b7-496b-82e7-8bbe6c0fc235	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	5d4e4d51b8c46e4bd5161b040ba59628d62bdbb937848f4f89a7655dddf1013a	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:15:59.807+00	2026-12-28 14:16:06.418+00	\N	2026-12-28 14:15:59.802073+00
c2834e14-243a-44a8-86ec-c450d8f94601	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	05c469ab5766495dad6cde3835e5bb4b91104d4248a040afb894e4e3ea0ecfc2	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:16:06.436+00	2026-12-28 14:16:26.503+00	\N	2026-12-28 14:16:06.431891+00
668a0ca0-8eba-4fab-b44b-fd66b4384ff8	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	2181d36c92f9a1e70d92de89adfa14c35be29f38c96e7baaf60dd9167bd5019b	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:16:26.525+00	2026-12-28 14:17:36.884+00	\N	2026-12-28 14:16:26.51354+00
d2927a72-aec9-44b7-9aa4-f53d68d45fc2	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	770ff1121b2e1f8e01a5dfb0aebacf416fd2f1ad3c60b0de9034655eb8447997	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:17:36.918+00	2026-12-28 14:31:37.123+00	\N	2026-12-28 14:17:36.903714+00
f997ba76-925b-4df1-a6b5-cfe140bd40f4	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	46de159f-f35e-45eb-acbc-d492c42ecc7b	aeb3eb448ee0b79f857bc5f6be8b4a52bd73ac5b3cb37200de20cbfa07a81f37	f	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/3.36.4 Chrome/150.0.7871.250 Electron/43.8.9 Safari/537.36	::1	2026-12-28 11:56:31.499+00	2027-01-04 14:31:37.14+00	\N	\N	2026-12-28 14:31:37.131483+00
4928ee8a-0d8b-450b-9f3a-1ce32f31e077	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	c627d780e12bb5417270af5cc5162b356528aa3fb313c94102aceb822384845e	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 14:18:27.404+00	2026-12-28 14:32:27.889+00	\N	2026-12-28 14:18:27.395119+00
abe4c367-639b-4dc5-ae02-2c60eec89581	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	8ba872f043519b03f1351be64febb7c2b3303b96f4c2600c31dbd3308ccea743	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 14:32:27.898+00	2026-12-28 14:37:01.696+00	\N	2026-12-28 14:32:27.894333+00
ff227756-1b72-4f48-82df-9f0df0fcc258	6c016ae7-97e6-4eb4-9a96-ee87e07f5248	a7c17afe-56a2-4af2-8fc0-360675fa5147	06885efa5c7d76c603f4584c3ebd0a705b7aaf8f5385993394587729b78ffacf	t	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	::1	2026-12-28 12:00:38.309+00	2027-01-27 14:37:01.77+00	\N	\N	2026-12-28 14:37:01.704035+00
\.


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.users (id, name, email, password_hash, status, failed_login_count, locked_until, last_login_at, created_at, updated_at) FROM stdin;
c3db68fc-4521-4cff-9b67-27c63b64a57a	Smoke	smoke.1798458336294@example.com	$argon2id$v=19$m=19456,t=2,p=1$+Z/q/sOtcrOMZPaQQeGbZQ$/dxrJDZY+YzeSKw3vJtHmMRhlzX/UvuxZKNfBervmls	active	0	2026-12-28 12:00:38.027603+00	2026-12-28 11:45:37.439+00	2026-12-28 11:45:36.784078+00	2026-12-28 11:45:38.028+00
814807a5-48fb-4544-bd4f-1b922221dd87	Smoke	smoke.1798458516343@example.com	$argon2id$v=19$m=19456,t=2,p=1$4feSaZid4ZJ9GjKUdIKOpg$snO7XsohbAaJN93mHuq3MljhuVlTti6+ZGjiHJBRQAc	active	0	2026-12-28 12:03:37.450475+00	2026-12-28 11:48:36.99+00	2026-12-28 11:48:36.661862+00	2026-12-28 11:48:37.448+00
6c016ae7-97e6-4eb4-9a96-ee87e07f5248	Somenath Das	browser.test@example.com	$argon2id$v=19$m=19456,t=2,p=1$Dn4Q8S8YinKMxyG4dEqKUw$K5ynKBE+/oR894QszsGxzhtcXA1lsk+0LFqu9zMjAPM	active	0	\N	2026-12-28 12:00:38.285+00	2026-12-28 11:55:56.656669+00	2026-12-28 12:00:38.287+00
133ae110-10b0-4c92-9a6b-d5ab84d7358e	Smoke Test	smoke.1798463353822@example.com	$argon2id$v=19$m=19456,t=2,p=1$Hnkgx1zs2biPl8AheeEE6Q$oUzq3rp6F1X3o0YODfpujALQexd/X00X2aj4xlzAY54	active	0	\N	\N	2026-12-28 13:09:14.024098+00	2026-12-28 13:09:14.024098+00
30e477f4-1eec-431a-a9f3-5bb3acef64c4	QA	qa940080892@example.com	$argon2id$v=19$m=19456,t=2,p=1$sNzJESF54uIyupQf8WnCYg$0tm2UfVqqUOlRYlpgruGRbm3RamPmO6i0VE2/XuWvKE	active	0	\N	\N	2026-12-28 14:05:04.438099+00	2026-12-28 14:05:04.438099+00
\.


--
-- Name: __drizzle_migrations_id_seq; Type: SEQUENCE SET; Schema: drizzle; Owner: -
--

SELECT pg_catalog.setval('drizzle.__drizzle_migrations_id_seq', 2, true);


--
-- Name: __drizzle_migrations __drizzle_migrations_pkey; Type: CONSTRAINT; Schema: drizzle; Owner: -
--

ALTER TABLE ONLY drizzle.__drizzle_migrations
    ADD CONSTRAINT __drizzle_migrations_pkey PRIMARY KEY (id);


--
-- Name: broker_tokens broker_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broker_tokens
    ADD CONSTRAINT broker_tokens_pkey PRIMARY KEY (provider);


--
-- Name: refresh_tokens refresh_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_pkey PRIMARY KEY (id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: refresh_tokens_family_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX refresh_tokens_family_idx ON public.refresh_tokens USING btree (family_id);


--
-- Name: refresh_tokens_hash_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX refresh_tokens_hash_unique ON public.refresh_tokens USING btree (token_hash);


--
-- Name: refresh_tokens_user_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX refresh_tokens_user_idx ON public.refresh_tokens USING btree (user_id);


--
-- Name: users_email_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX users_email_unique ON public.users USING btree (email);


--
-- Name: broker_tokens broker_tokens_connected_by_users_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broker_tokens
    ADD CONSTRAINT broker_tokens_connected_by_users_id_fk FOREIGN KEY (connected_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: refresh_tokens refresh_tokens_user_id_users_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict 7CcT4c7eBBEy2CC8FMSW4lavMGGs5JhzuKj0fXVCYZOBeYhAgbklmXTl1dsXxbh

