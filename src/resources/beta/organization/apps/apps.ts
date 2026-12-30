import { APIResource } from '../../../../core/resource';
import * as ProjectTagKeysAPI from './project-tag-keys/project-tag-keys';
import {
  BetaProjectTagKey,
  BetaProjectTagKeysPageCursor,
  BetaTagKeyArchivedError,
  BetaTagKeyArchivedErrorDetails,
  BetaTagKeyNotListError,
  BetaTagKeyNotListErrorDetails,
  BetaTagValueArchivedError,
  BetaTagValueArchivedErrorDetails,
  BetaTagValueNotOnListError,
  BetaTagValueNotOnListErrorDetails,
  BetaTooManyListedTagValuesError,
  BetaTooManyListedTagValuesErrorDetails,
  BetaTooManyUnlistedTagValuesError,
  BetaTooManyUnlistedTagValuesErrorDetails,
  BetaUnknownTagKeyError,
  BetaUnknownTagKeyErrorDetails,
  ProjectTagKeyListParams,
  ProjectTagKeyRetrieveParams,
  ProjectTagKeys,
} from './project-tag-keys/project-tag-keys';
import * as ProjectsAPI from './projects/projects';
import { Projects } from './projects/projects';

export class Apps extends APIResource {
  projectTagKeys: ProjectTagKeysAPI.ProjectTagKeys = new ProjectTagKeysAPI.ProjectTagKeys(this._client);
  projects: ProjectsAPI.Projects = new ProjectsAPI.Projects(this._client);
}

Apps.ProjectTagKeys = ProjectTagKeys;
Apps.BetaTagKeyArchivedError = BetaTagKeyArchivedError;
Apps.BetaTagKeyNotListError = BetaTagKeyNotListError;
Apps.BetaTagValueArchivedError = BetaTagValueArchivedError;
Apps.BetaTagValueNotOnListError = BetaTagValueNotOnListError;
Apps.BetaTooManyListedTagValuesError = BetaTooManyListedTagValuesError;
Apps.BetaTooManyUnlistedTagValuesError = BetaTooManyUnlistedTagValuesError;
Apps.BetaUnknownTagKeyError = BetaUnknownTagKeyError;
Apps.Projects = Projects;

export declare namespace Apps {
  export {
    ProjectTagKeys as ProjectTagKeys,
    BetaTagKeyArchivedError as BetaTagKeyArchivedError,
    BetaTagKeyNotListError as BetaTagKeyNotListError,
    BetaTagValueArchivedError as BetaTagValueArchivedError,
    BetaTagValueNotOnListError as BetaTagValueNotOnListError,
    BetaTooManyListedTagValuesError as BetaTooManyListedTagValuesError,
    BetaTooManyUnlistedTagValuesError as BetaTooManyUnlistedTagValuesError,
    BetaUnknownTagKeyError as BetaUnknownTagKeyError,
    type BetaProjectTagKey as BetaProjectTagKey,
    type BetaTagKeyArchivedErrorDetails as BetaTagKeyArchivedErrorDetails,
    type BetaTagKeyNotListErrorDetails as BetaTagKeyNotListErrorDetails,
    type BetaTagValueArchivedErrorDetails as BetaTagValueArchivedErrorDetails,
    type BetaTagValueNotOnListErrorDetails as BetaTagValueNotOnListErrorDetails,
    type BetaTooManyListedTagValuesErrorDetails as BetaTooManyListedTagValuesErrorDetails,
    type BetaTooManyUnlistedTagValuesErrorDetails as BetaTooManyUnlistedTagValuesErrorDetails,
    type BetaUnknownTagKeyErrorDetails as BetaUnknownTagKeyErrorDetails,
    type BetaProjectTagKeysPageCursor as BetaProjectTagKeysPageCursor,
    type ProjectTagKeyRetrieveParams as ProjectTagKeyRetrieveParams,
    type ProjectTagKeyListParams as ProjectTagKeyListParams,
  };

  export { Projects as Projects };
}
