/**
 * Move a parent and every related document into archive collections.
 * Keep the collection list in sync with functions/src/account/archiveParent.ts.
 * Local only — not imported by Next.js or Cloud Functions, so it is not part of either build.
 *
 * Usage:
 *   npm run archive-user -- <userId>
 *   npm run archive-user -- <userId> --project prod
 *
 * Default project is integration (`joystie-poc`).
 * Auth: `gcloud auth login`, or set GOOGLE_APPLICATION_CREDENTIALS to a service-account JSON.
 */

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const PROJECTS = {
  intgr: 'joystie-poc',
  prod: 'joystie-poc-prod',
  'joystie-poc': 'joystie-poc',
  'joystie-poc-prod': 'joystie-poc-prod',
};

const USAGE = `Usage: npm run archive-user -- <userId> [--project intgr|prod]

Moves the parent, children, challenges (and weeks), bonding invites, billing token,
charge history, promo redemption, and consultant orders into *_archive collections.
Also moves Storage families/<userId>/ to families_archive/<userId>/, clears live
Realtime Database funnel nodes, and deletes the Auth user.
Stops if users_archive/<userId> already exists.
Default project is intgr (joystie-poc).`;

function parseArgs(argv) {
  const positional = [];
  let project = 'intgr';
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') return { help: true };
    if (arg === '--project') {
      project = argv[i + 1];
      i += 1;
      continue;
    }
    if (arg.startsWith('--project=')) {
      project = arg.slice('--project='.length);
      continue;
    }
    if (arg.startsWith('-')) {
      throw new Error(`Unknown flag: ${arg}`);
    }
    positional.push(arg);
  }
  return { help: false, project, userId: positional[0], extra: positional.slice(1) };
}

async function accessToken() {
  const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (keyPath && existsSync(keyPath)) {
    const authEntry = join(root, 'functions', 'node_modules', 'google-auth-library');
    if (!existsSync(authEntry)) {
      throw new Error('google-auth-library is missing. Run npm install inside functions/ first.');
    }
    const { GoogleAuth } = require(authEntry);
    const auth = new GoogleAuth({
      keyFile: keyPath,
      scopes: [
        'https://www.googleapis.com/auth/datastore',
        'https://www.googleapis.com/auth/devstorage.read_write',
        'https://www.googleapis.com/auth/identitytoolkit',
        'https://www.googleapis.com/auth/firebase.database',
      ],
    });
    const client = await auth.getClient();
    const token = await client.getAccessToken();
    if (!token.token) throw new Error('Service account returned an empty access token.');
    return token.token;
  }

  try {
    const token = printGcloudAccessToken();
    if (!token) throw new Error('gcloud returned an empty access token.');
    return token;
  } catch (error) {
    if (error instanceof Error && error.message === 'gcloud returned an empty access token.') throw error;
    const detail = error?.stderr ? String(error.stderr).trim() : '';
    throw new Error(
      detail
        ? `Could not get a Google access token: ${detail}`
        : 'Could not get a Google access token. Run `gcloud auth login`, or set GOOGLE_APPLICATION_CREDENTIALS to a service-account JSON with Firestore access.',
    );
  }
}

function printGcloudAccessToken() {
  const options = { encoding: 'utf8', windowsHide: true };
  // Node refuses to spawn .cmd directly (EINVAL). gcloud on Windows is gcloud.cmd.
  if (process.platform === 'win32') {
    return execFileSync(
      process.env.ComSpec || 'cmd.exe',
      ['/d', '/s', '/c', 'gcloud auth print-access-token'],
      options,
    ).trim();
  }
  return execFileSync('gcloud', ['auth', 'print-access-token'], options).trim();
}

function docName(projectId, collection, userId) {
  return `projects/${projectId}/databases/(default)/documents/${collection}/${userId}`;
}

async function firestore(projectId, token, method, resourcePath, body) {
  const response = await fetch(
    `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/${resourcePath}`,
    {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'x-goog-user-project': projectId,
        'Content-Type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
  );
  const text = await response.text();
  const json = text ? JSON.parse(text) : null;
  if (!response.ok) {
    const message = json?.error?.message || response.statusText;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return json;
}

async function readDoc(projectId, token, collection, userId) {
  try {
    return await firestore(
      projectId,
      token,
      'GET',
      `documents/${collection}/${encodeURIComponent(userId)}`,
    );
  } catch (error) {
    if (error.status === 404) return null;
    throw error;
  }
}

const PARENT_QUERIES = [
  ['children', 'children_archive', 'parentId'],
  ['challenges', 'challenges_archive', 'parentId'],
  ['bonding_invites', 'bonding_invites_archive', 'parentId'],
  ['billing_charges', 'billing_charges_archive', 'uid'],
  ['consultant_orders', 'consultant_orders_archive', 'uid'],
];

const ID_DOCS = [
  ['billing_tokens', 'billing_tokens_archive'],
  ['promo_redemptions', 'promo_redemptions_archive'],
];

function stringField(value) {
  return { stringValue: value };
}

async function runQuery(projectId, token, collectionId, field, uid) {
  const rows = await firestore(projectId, token, 'POST', 'documents:runQuery', {
    structuredQuery: {
      from: [{ collectionId }],
      where: {
        fieldFilter: {
          field: { fieldPath: field },
          op: 'EQUAL',
          value: stringField(uid),
        },
      },
    },
  });
  return (rows || []).map((row) => row.document).filter(Boolean);
}

async function listSubdocs(projectId, token, parentResource) {
  const listed = await firestore(projectId, token, 'GET', `${parentResource}?pageSize=200`);
  return listed?.documents || [];
}

function archiveFields(fields, archivedAt) {
  return {
    ...fields,
    archivedAt: stringField(archivedAt),
    archivedBy: stringField('script'),
  };
}

async function commitWrites(projectId, token, writes) {
  for (let i = 0; i < writes.length; i += 400) {
    await firestore(projectId, token, 'POST', 'documents:commit', {
      writes: writes.slice(i, i + 400),
    });
  }
}

async function moveStorage(projectId, token, uid) {
  const buckets = [`${projectId}.firebasestorage.app`, `${projectId}.appspot.com`];
  const prefix = `families/${uid}/`;
  for (const bucket of buckets) {
    const listed = await fetch(
      `https://storage.googleapis.com/storage/v1/b/${bucket}/o?prefix=${encodeURIComponent(prefix)}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (listed.status === 404) continue;
    if (!listed.ok) {
      console.error(`Storage list failed for ${bucket}: ${listed.status}`);
      continue;
    }
    const body = await listed.json();
    for (const item of body.items || []) {
      if (!item.name || item.name.endsWith('/')) continue;
      const dest = `families_archive/${uid}/${item.name.slice(prefix.length)}`;
      const copy = await fetch(
        `https://storage.googleapis.com/storage/v1/b/${bucket}/o/${encodeURIComponent(item.name)}/rewriteTo/b/${bucket}/o/${encodeURIComponent(dest)}`,
        { method: 'POST', headers: { Authorization: `Bearer ${token}` } },
      );
      if (!copy.ok) {
        console.error(`Could not copy ${item.name}`);
        continue;
      }
      await fetch(
        `https://storage.googleapis.com/storage/v1/b/${bucket}/o/${encodeURIComponent(item.name)}`,
        { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } },
      );
    }
    return;
  }
}

async function clearRtdb(projectId, token, uid, inviteIds) {
  const bases = [
    `https://${projectId}-default-rtdb.firebaseio.com`,
    `https://${projectId}.firebaseio.com`,
  ];
  const paths = [
    `onboardingBondingPublic/${uid}`,
    `onboardingBondingMeta/${uid}`,
    `onboardingChildProgress/${uid}`,
    `onboardingParentProgress/${uid}`,
    ...inviteIds.map((id) => `onboardingBondingInvites/${id}`),
  ];
  for (const base of bases) {
    const probe = await fetch(`${base}/.json?shallow=true`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!probe.ok) continue;
    await Promise.all(
      paths.map((path) =>
        fetch(`${base}/${path}.json`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }),
      ),
    );
    return;
  }
}

async function deleteAuthUser(projectId, token, uid) {
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/projects/${projectId}/accounts:delete`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ localId: uid }),
    },
  );
  if (!response.ok && response.status !== 400) {
    const text = await response.text();
    console.error(`Auth user was not deleted (${response.status}). ${text.slice(0, 240)}`);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.userId) {
    console.log(USAGE);
    process.exit(args.help ? 0 : 1);
  }
  if (!args.project || args.extra.length > 0) {
    console.error('Pass a single user id.');
    console.error(USAGE);
    process.exit(1);
  }

  const projectId = PROJECTS[args.project];
  if (!projectId) {
    console.error(`Unknown project "${args.project}". Use intgr or prod.`);
    process.exit(1);
  }

  const token = await accessToken();
  const [userDoc, archiveDoc] = await Promise.all([
    readDoc(projectId, token, 'users', args.userId),
    readDoc(projectId, token, 'users_archive', args.userId),
  ]);

  if (!userDoc) {
    console.error(`No users/${args.userId} in ${projectId}.`);
    process.exit(1);
  }
  if (archiveDoc) {
    console.error(
      `users_archive/${args.userId} already exists in ${projectId}. Left users/${args.userId} in place.`,
    );
    process.exit(1);
  }

  const archivedAt = new Date().toISOString();
  const writes = [
    {
      update: {
        name: docName(projectId, 'users_archive', args.userId),
        fields: archiveFields(userDoc.fields, archivedAt),
      },
      currentDocument: { exists: false },
    },
    {
      delete: docName(projectId, 'users', args.userId),
      currentDocument: { exists: true },
    },
  ];

  for (const [live, archive] of ID_DOCS) {
    const doc = await readDoc(projectId, token, live, args.userId);
    if (!doc) continue;
    writes.push({
      update: {
        name: docName(projectId, archive, args.userId),
        fields: archiveFields(doc.fields, archivedAt),
      },
    });
    writes.push({ delete: docName(projectId, live, args.userId) });
  }

  const inviteIds = [];
  for (const [live, archive, field] of PARENT_QUERIES) {
    const docs = await runQuery(projectId, token, live, field, args.userId);
    for (const doc of docs) {
      const id = doc.name.split('/').pop();
      writes.push({
        update: {
          name: docName(projectId, archive, id),
          fields: archiveFields(doc.fields, archivedAt),
        },
      });
      writes.push({ delete: doc.name });
      if (live === 'bonding_invites') inviteIds.push(id);
      if (live === 'challenges') {
        const weeks = await listSubdocs(projectId, token, `documents/challenges/${id}/weeks`);
        for (const week of weeks) {
          const weekId = week.name.split('/').pop();
          writes.push({
            update: {
              name: `${docName(projectId, archive, id)}/weeks/${weekId}`,
              fields: archiveFields(week.fields, archivedAt),
            },
          });
          writes.push({ delete: week.name });
        }
      }
    }
  }

  await commitWrites(projectId, token, writes);
  await moveStorage(projectId, token, args.userId);
  await clearRtdb(projectId, token, args.userId, inviteIds);
  await deleteAuthUser(projectId, token, args.userId);

  const email = userDoc.fields?.email?.stringValue || '(no email)';
  console.log(
    `Archived users/${args.userId} (${email}) and related documents in ${projectId}.`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
