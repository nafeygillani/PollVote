import PageHeader from '../components/PageHeader.jsx';
import PollEditor from '../components/PollEditor.jsx';

export default function CreatePoll() {
  return (
    <div className="narrow">
      <PageHeader
        eyebrow="Organizer"
        title="Create a poll"
        subtitle="Set up an election or survey with one or more questions and a closing time."
      />
      <PollEditor />
    </div>
  );
}
