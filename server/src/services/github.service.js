import { Octokit } from 'octokit';
const octokit = new Octokit({ auth: process.env.GITHUB_APP_TOKEN || undefined });

export async function fetchGithubProfile(username) {
  const { data } = await octokit.rest.users.getByUsername({ username });
  return data;
}
export async function fetchGithubRepos(username) {
  const repos = await octokit.paginate(octokit.rest.repos.listForUser, {
    username, per_page: 100, sort: 'updated', direction: 'desc'
  });
  return repos.filter(repo => !repo.fork && !repo.archived && repo.size > 0);
}
