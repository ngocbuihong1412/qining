<div align="center">

# Qining.

**Posez une question. Toute la salle répond.**

Des quiz en direct pour vos réunions et vos cours, sur votre propre serveur.
Aucun compte pour les participants. Aucune application à installer.

[Démarrage rapide](#démarrage-rapide) · [Fonctionnalités](#fonctionnalités) · [Documentation (en anglais)](docs/en/README.md)

[English](README.md) · [Tiếng Việt](README.vi.md) · **Français** · [日本語](README.ja.md) · [简体中文](README.zh.md) · [العربية](README.ar.md)

<img src="docs/images/hero-fr-light.webp" width="49%" alt="L’écran de l’animateur pendant une question, à côté du téléphone d’un participant (thème clair)">
<img src="docs/images/hero-fr-dark.webp" width="49%" alt="L’écran de l’animateur pendant une question, à côté du téléphone d’un participant (thème sombre)">

</div>

## Pourquoi Qining ?

« Des questions ? » Silence. Tout le monde a connu ce moment.

Avec Qining, chacun peut répondre. Vous partagez un lien ou un code à six caractères, les participants saisissent leur nom et leur fonction, et les réponses s’affichent sur votre écran au fur et à mesure.

L’installation est tout aussi simple : **un seul processus, un seul fichier SQLite, aucune étape de build.** Vos questions et vos résultats restent sur votre serveur.

## Démarrage rapide

**Avec Docker**

```sh
git clone https://github.com/ngocbuihong1412/qining.git
cd qining
docker compose up -d
```

**Avec [Bun](https://bun.sh)** 1.3 ou une version plus récente

```sh
git clone https://github.com/ngocbuihong1412/qining.git
cd qining
bun install
bun run start
```

Ouvrez <http://localhost:3000>, créez un compte animateur et rédigez votre première question.

**Vous voulez participer depuis un téléphone ?** Un téléphone ne peut pas ouvrir `localhost`. Lancez plutôt Qining avec l’adresse réseau de votre ordinateur. Avec Docker, indiquez `PUBLIC_URL` dans un fichier `.env`. Avec Bun :

```sh
PUBLIC_URL=http://192.168.1.20:3000 bun run start
```

Pour une mise en ligne sur internet, consultez [Déploiement](docs/en/start/deployment.md).

## Comment ça marche

1. **Rédigez** un quiz dans l’éditeur, ou importez-le depuis Excel.
2. **Ouvrez une salle** et partagez le lien ou le code.
3. **Animez en direct.** Passez à la suite quand vous êtes prêt, ou laissez faire le minuteur.
4. **Consultez** les résultats, puis téléchargez-les en CSV.

## Fonctionnalités

| | |
| --- | --- |
| **Trois types de questions** | Choix unique, choix multiple et question ouverte |
| **Anonyme ou nominatif** | À choisir pour chaque salle. Dans une salle anonyme, la base de données n’enregistre pas qui a donné quelle réponse |
| **À votre rythme** | Avancez à la main, ou réglez un minuteur de 5 à 600 secondes |
| **Résultats en direct** | Les réponses arrivent pendant que la question est encore ouverte |
| **Import Excel** | Remplissez un modèle et créez plusieurs quiz à la fois |
| **Six langues** | Anglais, vietnamien, français, japonais, chinois et arabe, avec affichage de droite à gauche |
| **Clair et sombre** | Selon l’appareil, ou selon votre choix |
| **S’intègre à vos outils** | API REST, et salles à intégrer dans un intranet ou une plateforme de formation |

## Documentation

La documentation existe en anglais et en vietnamien. Elle est aussi incluse dans l’application, à l’adresse `/docs`.

| Je veux… | À lire (en anglais) |
| --- | --- |
| Installer et configurer | [Docker](docs/en/start/docker.md) · [Bun](docs/en/start/installation.md) · [Configuration](docs/en/start/configuration.md) |
| Mettre en ligne, sauvegarder, mettre à jour | [Déploiement](docs/en/start/deployment.md) |
| Rédiger des quiz et animer des salles | [Quiz](docs/en/use/quizzes.md) · [Excel](docs/en/use/excel.md) · [Salles](docs/en/use/rooms.md) · [Résultats](docs/en/use/results.md) |
| Connecter un autre système | [API REST](docs/en/develop/rest-api.md) · [Intégration](docs/en/develop/embedding.md) |
| Comprendre le code | [Architecture](docs/en/develop/architecture.md) |

## Développement

```sh
bun run dev        # redémarre quand le code source change
bun test
bun run typecheck
```

Écrit avec TypeScript, [Hono](https://hono.dev), [Kysely](https://kysely.dev), SQLite et Handlebars. Le code du navigateur est en JavaScript pur.

## Contribuer

Signalements de bugs, idées et traductions sont les bienvenus. Lisez [CONTRIBUTING.md](CONTRIBUTING.md) avant d’ouvrir une pull request. Pour ajouter une langue, suivez le [guide de traduction](docs/en/develop/translations.md).

Vous avez trouvé une faille de sécurité ? Signalez-la en privé, comme indiqué dans [SECURITY.md](SECURITY.md).

## Licence

Le code source de Qining est public, sous licence [FSL-1.1-MIT](LICENSE).

- **Vous pouvez** l’utiliser gratuitement, y compris au sein de votre entreprise, et l’adapter à vos besoins.
- **Vous ne pouvez pas** le vendre, ni le proposer comme produit ou service concurrent de Qining.
- **Deux ans** après sa publication, chaque version devient disponible sous licence MIT.

Ceci n’est qu’un résumé. Seul le fichier [LICENSE](LICENSE) fait foi.

La police Be Vietnam Pro est sous licence [SIL Open Font License](public/fonts/OFL.txt).
